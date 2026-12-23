import { type FixedCost, fixedCostCreate, fixedCostFields, fixedCostUpdate, idParams } from '@virage/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { type FixedCostRow, fixedCosts } from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const LOGGED_FIELDS = Object.keys(fixedCostFields.shape);

/** Insurance, tax and everything else that is paid regularly. */
export async function fixedCostRoutes(app: App, { orm }: { orm: Orm }) {
  const entry = (row: FixedCostRow) => ({ vehicleId: row.vehicleId, entity: 'fixedCost' as const, entityId: row.id, label: row.title });

  function checkPeriod({ startsOn, endsOn }: Pick<FixedCostRow, 'startsOn' | 'endsOn'>) {
    if (endsOn !== null && endsOn < startsOn) throw badRequest('endsOn must not be before startsOn');
  }

  app.get('/api/vehicles/:id/fixed-costs', { schema: { params: idParams } }, async (request): Promise<FixedCost[]> => {
    requireVehicle(orm, request.params.id);
    return orm.select().from(fixedCosts).where(eq(fixedCosts.vehicleId, request.params.id)).orderBy(asc(fixedCosts.startsOn), asc(fixedCosts.title)).all();
  });

  app.post('/api/vehicles/:id/fixed-costs', { schema: { params: idParams, body: fixedCostCreate } }, async (request, reply): Promise<FixedCost> => {
    const vehicleId = request.params.id;
    requireVehicle(orm, vehicleId);
    const row = orm.transaction((tx) => {
      const created = tx.insert(fixedCosts).values({ ...request.body, id: newId(), vehicleId }).returning().get();
      checkPeriod(created);
      recordChange(tx, { ...entry(created), action: 'create', diff: diffFields(null, created, LOGGED_FIELDS) });
      return created;
    });
    reply.code(201);
    return row;
  });

  app.patch('/api/fixed-costs/:id', { schema: { params: idParams, body: fixedCostUpdate } }, async (request): Promise<FixedCost> => {
    return orm.transaction((tx) => {
      const before = tx.select().from(fixedCosts).where(eq(fixedCosts.id, request.params.id)).get();
      if (!before) throw notFound('fixed cost');
      const after = tx.update(fixedCosts).set({ ...request.body, updatedAt: now }).where(eq(fixedCosts.id, before.id)).returning().get();
      checkPeriod(after);
      recordChange(tx, { ...entry(after), action: 'update', diff: diffFields(before, after, LOGGED_FIELDS) });
      return after;
    });
  });

  app.delete('/api/fixed-costs/:id', { schema: { params: idParams } }, async (request, reply) => {
    orm.transaction((tx) => {
      const row = tx.delete(fixedCosts).where(eq(fixedCosts.id, request.params.id)).returning().get();
      if (!row) throw notFound('fixed cost');
      recordChange(tx, { ...entry(row), action: 'delete', diff: diffFields(row, null, LOGGED_FIELDS) });
    });
    return reply.code(204).send();
  });
}
