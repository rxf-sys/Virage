import { type Change, changesQuery, compareQuery, type Comparison, idParams, versionCreate, type VersionSummary } from '@virage/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { versions, type VersionRow } from '../db/schema.js';
import { notFound } from '../errors.js';
import { createVersion, currentSnapshot, diffSnapshots, listChanges } from '../history.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

const toVersionSummary = ({ snapshot, ...rest }: VersionRow): VersionSummary => ({
  ...rest,
  partCount: snapshot.parts.length,
  partsValueCents: snapshot.parts.reduce((sum, p) => sum + (p.priceCents ?? 0) * p.quantity, 0),
});

export const CURRENT = 'current';

export async function versionRoutes(app: App, { orm }: { orm: Orm }) {
  app.get('/api/vehicles/:id/versions', { schema: { params: idParams } }, async (request): Promise<VersionSummary[]> => {
    requireVehicle(orm, request.params.id);
    const rows = orm.select().from(versions).where(eq(versions.vehicleId, request.params.id)).orderBy(desc(versions.number)).all();
    return rows.map(toVersionSummary);
  });

  app.post('/api/vehicles/:id/versions', { schema: { params: idParams, body: versionCreate } }, async (request, reply): Promise<VersionSummary> => {
    requireVehicle(orm, request.params.id);
    const row = createVersion(orm, request.params.id, { label: request.body.label, note: request.body.note ?? null });
    reply.code(201);
    return toVersionSummary(row);
  });

  app.get('/api/versions/:id', { schema: { params: idParams } }, async (request) => {
    const row = orm.select().from(versions).where(eq(versions.id, request.params.id)).get();
    if (!row) throw notFound('version');
    return row;
  });

  app.get(
    '/api/vehicles/:id/compare',
    { schema: { params: idParams, querystring: compareQuery } },
    async (request): Promise<Comparison> => {
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
      const resolve = (ref: string) => {
        if (ref === CURRENT) {
          const snapshot = currentSnapshot(orm, vehicleId)!;
          return { ref: { id: CURRENT, number: null, label: 'Aktueller Stand', createdAt: null }, snapshot };
        }
        const row = orm
          .select()
          .from(versions)
          .where(and(eq(versions.id, ref), eq(versions.vehicleId, vehicleId)))
          .get();
        if (!row) return undefined;
        return { ref: { id: row.id, number: row.number, label: row.label, createdAt: row.createdAt }, snapshot: row.snapshot };
      };
      const from = resolve(request.query.from);
      const to = resolve(request.query.to ?? CURRENT);
      if (!from || !to) throw notFound('version');
      return { from: from.ref, to: to.ref, diff: diffSnapshots(from.snapshot, to.snapshot) };
    },
  );

  app.get('/api/vehicles/:id/changes', { schema: { params: idParams, querystring: changesQuery } }, async (request): Promise<Change[]> => {
    requireVehicle(orm, request.params.id);
    return listChanges(orm, request.params.id, request.query.limit ?? 100);
  });
}
