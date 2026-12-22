import { type FaultScan, faultScanCreate, idParams } from '@virage/shared';
import { desc, eq } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { faultScans } from '../db/schema.js';
import { notFound } from '../errors.js';
import { recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

/** History label, e.g. "P0171, P0301" or "keine Fehler". */
function scanLabel(scan: { action: string; stored: string[]; pending: string[] }) {
  if (scan.action === 'clear') return 'Fehlerspeicher gelöscht';
  const codes = [...scan.stored, ...scan.pending];
  return codes.length === 0 ? 'keine Fehler' : codes.join(', ');
}

export async function faultRoutes(app: App, { orm }: { orm: Orm }) {
  app.get('/api/vehicles/:id/fault-scans', { schema: { params: idParams } }, async (request): Promise<FaultScan[]> => {
    requireVehicle(orm, request.params.id);
    return orm.select().from(faultScans).where(eq(faultScans.vehicleId, request.params.id)).orderBy(desc(faultScans.createdAt)).all();
  });

  app.post(
    '/api/vehicles/:id/fault-scans',
    { schema: { params: idParams, body: faultScanCreate } },
    async (request, reply): Promise<FaultScan> => {
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
      const { action, milOn = null, stored = [], pending = [], source = null } = request.body;
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(faultScans)
          .values({ id: newId(), vehicleId, action, milOn, stored, pending, source: source?.trim() || null })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'fault',
          entityId: created.id,
          action: 'create',
          label: scanLabel(created),
          diff: {},
        });
        return created;
      });
      reply.code(201);
      return row;
    },
  );

  app.delete('/api/fault-scans/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm.delete(faultScans).where(eq(faultScans.id, request.params.id)).returning().get();
    if (!row) throw notFound('fault scan');
    return reply.code(204).send();
  });
}
