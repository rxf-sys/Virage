import { type CodingScan, codingScanUpdate, codingUploadQuery, idParams } from '@virage/shared';
import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { parseAutoScan } from '../autoScan.js';
import type { Orm } from '../db/client.js';
import { codingScans, versions } from '../db/schema.js';
import { badRequest, HttpError, notFound } from '../errors.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { decodeLog } from '../vcds.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

const MAX_BYTES = 5 * 1024 * 1024;
const { text: _text, ...summary } = getTableColumns(codingScans);

/** Label in the history, e.g. "Auto-Scan vom 13.12.2026". */
function scanLabel({ scannedAt, createdAt }: Pick<CodingScan, 'scannedAt' | 'createdAt'>) {
  const [year, month, day] = (scannedAt ?? createdAt).slice(0, 10).split('-');
  return `Auto-Scan vom ${day}.${month}.${year}`;
}

/** VCDS Auto-Scans: how every control unit was coded at a time. */
export async function codingRoutes(app: App, { orm }: { orm: Orm }) {
  function checkVersion(vehicleId: string, versionId: string | null) {
    if (versionId === null) return;
    const version = orm.select({ id: versions.id }).from(versions).where(and(eq(versions.id, versionId), eq(versions.vehicleId, vehicleId))).get();
    if (!version) throw badRequest('versionId is not a version of this vehicle');
  }

  const entry = (row: CodingScan) => ({ vehicleId: row.vehicleId, entity: 'coding' as const, entityId: row.id, label: scanLabel(row) });

  app.get('/api/vehicles/:id/coding-scans', { schema: { params: idParams } }, async (request): Promise<CodingScan[]> => {
    requireVehicle(orm, request.params.id);
    return orm
      .select(summary)
      .from(codingScans)
      .where(eq(codingScans.vehicleId, request.params.id))
      .orderBy(desc(sql`coalesce(${codingScans.scannedAt}, ${codingScans.createdAt})`))
      .all();
  });

  app.post(
    '/api/vehicles/:id/coding-scans',
    { schema: { params: idParams, querystring: codingUploadQuery } },
    async (request, reply): Promise<CodingScan> => {
      const vehicleId = request.params.id;
      const versionId = request.query.versionId ?? null;
      requireVehicle(orm, vehicleId);
      checkVersion(vehicleId, versionId);
      if (!request.isMultipart()) throw badRequest('expected multipart/form-data');
      const upload = await request.file({ limits: { fileSize: MAX_BYTES } });
      if (!upload) throw badRequest('no file uploaded');

      const text = decodeLog(await upload.toBuffer());
      const parsed = parseAutoScan(text);
      if (parsed.units.length === 0) throw new HttpError(422, 'In der Datei stehen keine Steuergeräte. Bitte das gespeicherte Protokoll eines Auto-Scans aus VCDS wählen.');

      const row = orm.transaction((tx) => {
        const created = tx
          .insert(codingScans)
          .values({ ...parsed, id: newId(), vehicleId, versionId, originalName: upload.filename, text })
          .returning(summary)
          .get();
        recordChange(tx, { ...entry(created), action: 'create', diff: {} });
        return created;
      });
      reply.code(201);
      return row;
    },
  );

  app.get('/api/coding-scans/:id/file', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm.select().from(codingScans).where(eq(codingScans.id, request.params.id)).get();
    if (!row) throw notFound('coding scan');
    const safeName = row.originalName.replace(/[^\w.\- ]/g, '_');
    return reply.type('text/plain; charset=utf-8').header('content-disposition', `attachment; filename="${safeName}"`).send(row.text);
  });

  app.patch('/api/coding-scans/:id', { schema: { params: idParams, body: codingScanUpdate } }, async (request): Promise<CodingScan> => {
    const before = orm.select(summary).from(codingScans).where(eq(codingScans.id, request.params.id)).get();
    if (!before) throw notFound('coding scan');
    checkVersion(before.vehicleId, request.body.versionId);
    return orm.transaction((tx) => {
      const after = tx.update(codingScans).set({ versionId: request.body.versionId }).where(eq(codingScans.id, before.id)).returning(summary).get();
      recordChange(tx, { ...entry(after), action: 'update', diff: diffFields(before, after, ['versionId']) });
      return after;
    });
  });

  app.delete('/api/coding-scans/:id', { schema: { params: idParams } }, async (request, reply) => {
    orm.transaction((tx) => {
      const row = tx.delete(codingScans).where(eq(codingScans.id, request.params.id)).returning(summary).get();
      if (!row) throw notFound('coding scan');
      recordChange(tx, { ...entry(row), action: 'delete', diff: {} });
    });
    return reply.code(204).send();
  });
}
