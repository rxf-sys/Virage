import { fuelCreate, type FuelEntry, fuelFields, type FuelLog, fuelUpdate, idParams } from '@virage/shared';
import { desc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { type FuelEntryRow, fuelEntries } from '../db/schema.js';
import { conflict, notFound } from '../errors.js';
import { computeFuelStats } from '../fuel.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { raiseMileage, requireVehicle } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const FUEL_LOGGED_FIELDS = Object.keys(fuelFields.shape);

/** History label, e.g. "16.12.2026". */
const fuelLabel = (row: FuelEntryRow) => row.date.split('-').reverse().join('.');

export async function fuelRoutes(app: App, { orm }: { orm: Orm }) {
  app.get('/api/vehicles/:id/fuel', { schema: { params: idParams } }, async (request): Promise<FuelLog> => {
    requireVehicle(orm, request.params.id);
    const entries = orm
      .select()
      .from(fuelEntries)
      .where(eq(fuelEntries.vehicleId, request.params.id))
      .orderBy(desc(fuelEntries.mileageKm), desc(fuelEntries.date))
      .all();
    return { entries, stats: computeFuelStats(entries) };
  });

  app.post('/api/vehicles/:id/fuel', { schema: { params: idParams, body: fuelCreate } }, async (request, reply): Promise<FuelEntry> => {
    const input = request.body;
    const vehicleId = request.params.id;
    requireVehicle(orm, vehicleId);
    const known = input.id && orm.select().from(fuelEntries).where(eq(fuelEntries.id, input.id)).get();
    if (known) {
      if (known.vehicleId !== vehicleId) throw conflict('id is taken');
      return known;
    }
    const entry = orm.transaction((tx) => {
      const row = tx
        .insert(fuelEntries)
        .values({
          ...input,
          date: input.date!,
          mileageKm: input.mileageKm!,
          volumeMl: input.volumeMl!,
          totalCents: input.totalCents!,
          id: input.id ?? newId(),
          vehicleId,
        })
        .returning()
        .get();
      recordChange(tx, {
        vehicleId,
        entity: 'fuel',
        entityId: row.id,
        action: 'create',
        label: fuelLabel(row),
        diff: diffFields(null, row, FUEL_LOGGED_FIELDS),
      });
      raiseMileage(tx, row.vehicleId, row.mileageKm);
      return row;
    });
    reply.code(201);
    return entry;
  });

  app.patch('/api/fuel/:id', { schema: { params: idParams, body: fuelUpdate } }, async (request): Promise<FuelEntry> => {
    const input = request.body;
    const row = orm.transaction((tx) => {
      const before = tx.select().from(fuelEntries).where(eq(fuelEntries.id, request.params.id)).get();
      if (!before) return undefined;
      const after = tx
        .update(fuelEntries)
        .set({ ...input, updatedAt: now })
        .where(eq(fuelEntries.id, before.id))
        .returning()
        .get();
      recordChange(tx, {
        vehicleId: after.vehicleId,
        entity: 'fuel',
        entityId: after.id,
        action: 'update',
        label: fuelLabel(after),
        diff: diffFields(before, after, FUEL_LOGGED_FIELDS),
      });
      raiseMileage(tx, after.vehicleId, after.mileageKm);
      return after;
    });
    if (!row) throw notFound('fuel entry');
    return row;
  });

  app.delete('/api/fuel/:id', { schema: { params: idParams } }, async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(fuelEntries).where(eq(fuelEntries.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'fuel',
          entityId: row.id,
          action: 'delete',
          label: fuelLabel(row),
          diff: diffFields(row, null, FUEL_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) throw notFound('fuel entry');
    return reply.code(204).send();
  });
}
