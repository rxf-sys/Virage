import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { documentUpdate, type ExpiringDocument, fileQuery, fileUploadQuery, idParams, type StoredFile } from '@virage/shared';
import { and, asc, desc, eq, isNotNull, ne } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { files, type FileRow, vehicles } from '../db/schema.js';
import { badRequest, HttpError, notFound } from '../errors.js';
import { type DetectedType, detectFileType } from '../fileType.js';
import { newId } from '../ids.js';
import { compareDue, computeDue, todayIso } from '../maintenance.js';
import type { Thumbnails } from '../thumbnails.js';
import type { App } from '../validation.js';
import { requireVehicle, vehicleLabel } from './vehicles.js';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
/** A stored file never changes; a new one has a new ID. */
const CACHE_FOREVER = 'private, max-age=31536000, immutable';

const FILE_TYPES: Record<DetectedType, { kind: FileRow['kind']; ext: string }> = {
  'image/jpeg': { kind: 'photo', ext: '.jpg' },
  'image/png': { kind: 'photo', ext: '.png' },
  'image/webp': { kind: 'photo', ext: '.webp' },
  'image/heic': { kind: 'photo', ext: '.heic' },
  'application/pdf': { kind: 'document', ext: '.pdf' },
  'model/gltf-binary': { kind: 'model', ext: '.glb' },
};

/** Due status of a document's expiry date; null when it has none. */
export const expiryDue = (expiresOn: string | null, today = todayIso()) =>
  expiresOn
    ? computeDue(
        { intervalMonths: null, intervalKm: null, lastDoneDate: null, lastDoneKm: null, dueDate: expiresOn, dueKm: null },
        null,
        today,
      )
    : null;

export function toFileDto(row: FileRow) {
  return {
    id: row.id,
    vehicleId: row.vehicleId,
    kind: row.kind,
    category: row.category,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    expiresOn: row.expiresOn,
    due: expiryDue(row.expiresOn),
    createdAt: row.createdAt,
    url: `/api/files/${row.id}`,
  };
}

interface FileRouteOptions {
  orm: Orm;
  uploadsDir: string;
  thumbnails: Thumbnails;
}

export async function fileRoutes(app: App, { orm, uploadsDir, thumbnails }: FileRouteOptions) {
  const storagePath = (row: Pick<FileRow, 'vehicleId' | 'storageName'>) => path.join(uploadsDir, row.vehicleId, row.storageName);

  async function removeFile(row: FileRow) {
    await fs.rm(storagePath(row), { force: true });
    await thumbnails.remove(row);
  }

  app.get('/api/vehicles/:id/files', { schema: { params: idParams } }, async (request): Promise<StoredFile[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const rows = orm.select().from(files).where(eq(files.vehicleId, vehicle.id)).orderBy(desc(files.createdAt)).all();
    return rows.map(toFileDto);
  });

  app.post(
    '/api/vehicles/:id/files',
    { schema: { params: idParams, querystring: fileUploadQuery } },
    async (request, reply): Promise<StoredFile> => {
      const vehicle = requireVehicle(orm, request.params.id);

      const upload = await request.file({ limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
      if (!upload) throw badRequest('no file in request');

      const id = newId();
      const dir = path.join(uploadsDir, vehicle.id);
      const incoming = path.join(dir, `${id}.part`);
      const reject = async (status: number, message: string) => {
        await fs.rm(incoming, { force: true });
        return new HttpError(status, message);
      };
      await fs.mkdir(dir, { recursive: true });
      try {
        await pipeline(upload.file, createWriteStream(incoming));
      } catch (error) {
        await fs.rm(incoming, { force: true });
        throw error;
      }
      if (upload.file.truncated) throw await reject(413, `files are limited to ${MAX_UPLOAD_BYTES} bytes`);

      // The content decides, not the MIME type or file name sent by the client.
      const mimeType = await detectFileType(incoming);
      if (!mimeType) throw await reject(415, `unsupported file content (sent as ${upload.mimetype})`);
      const detected = FILE_TYPES[mimeType];
      const asSideView = request.query.kind === 'sideview';
      if (asSideView && (detected.kind !== 'photo' || mimeType === 'image/heic')) {
        throw await reject(415, 'a side view must be a JPEG, PNG or WebP image');
      }
      const type = asSideView ? { ...detected, kind: 'sideview' as const } : detected;
      const storageName = `${id}${type.ext}`;
      const target = path.join(dir, storageName);
      await fs.rename(incoming, target);

      const { size } = await fs.stat(target);
      const category = type.kind === 'document' ? (request.query.category ?? 'other') : null;
      const row = orm
        .insert(files)
        .values({
          id,
          vehicleId: vehicle.id,
          kind: type.kind,
          category,
          originalName: path.basename(upload.filename).slice(0, 200) || storageName,
          mimeType,
          sizeBytes: size,
          storageName,
        })
        .returning()
        .get();

      // The first photo becomes the cover automatically.
      if (type.kind === 'photo' && vehicle.coverFileId === null) {
        orm.update(vehicles).set({ coverFileId: row.id }).where(eq(vehicles.id, vehicle.id)).run();
      }
      // A vehicle has one side view: the new upload replaces the previous one.
      if (type.kind === 'sideview') {
        orm.update(vehicles).set({ sideViewFileId: row.id }).where(eq(vehicles.id, vehicle.id)).run();
        const previous = orm
          .delete(files)
          .where(and(eq(files.vehicleId, vehicle.id), eq(files.kind, 'sideview'), ne(files.id, row.id)))
          .returning()
          .all();
        await Promise.all(previous.map(removeFile));
      }
      reply.code(201);
      return toFileDto(row);
    },
  );

  app.get('/api/files/:id', { schema: { params: idParams, querystring: fileQuery } }, async (request, reply) => {
    const row = orm.select().from(files).where(eq(files.id, request.params.id)).get();
    if (!row) throw notFound('file');
    const filePath = storagePath(row);
    try {
      await fs.access(filePath);
    } catch {
      request.log.error({ fileId: row.id }, 'stored file missing on disk');
      return reply.code(404).send({ error: 'Not Found', message: 'file content missing' });
    }
    const { w: width } = request.query;
    if (width && row.mimeType.startsWith('image/')) {
      try {
        const thumbnail = await thumbnails.get({ id: row.id, vehicleId: row.vehicleId, file: filePath }, width);
        return reply.type('image/webp').header('cache-control', CACHE_FOREVER).send(createReadStream(thumbnail));
      } catch (error) {
        request.log.warn({ err: error, fileId: row.id }, 'no thumbnail, sending the original');
      }
    }
    return (
      reply
        // Browsers apply the page's policy to their built-in PDF viewer, which it would break.
        .removeHeader('content-security-policy')
        .type(row.mimeType)
        .header('content-length', row.sizeBytes)
        .header('cache-control', CACHE_FOREVER)
        .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(row.originalName)}`)
        .send(createReadStream(filePath))
    );
  });

  app.patch('/api/files/:id', { schema: { params: idParams, body: documentUpdate } }, async (request): Promise<StoredFile> => {
    const row = orm.select().from(files).where(eq(files.id, request.params.id)).get();
    if (!row) throw notFound('file');
    if (row.kind !== 'document') throw badRequest('only documents have a category and expiry date');
    const updated = orm.update(files).set(request.body).where(eq(files.id, row.id)).returning().get();
    return toFileDto(updated);
  });

  /** Documents with an expiry date across all vehicles, most urgent first. */
  app.get('/api/documents/expiring', async (): Promise<ExpiringDocument[]> => {
    const rows = orm
      .select({ file: files, vehicle: vehicles })
      .from(files)
      .innerJoin(vehicles, eq(files.vehicleId, vehicles.id))
      .where(and(eq(files.kind, 'document'), isNotNull(files.expiresOn)))
      .orderBy(asc(files.expiresOn))
      .all();
    const today = todayIso();
    return rows
      .map(({ file, vehicle }) => ({ ...toFileDto(file), due: expiryDue(file.expiresOn, today)!, vehicleLabel: vehicleLabel(vehicle) }))
      .sort((a, b) => compareDue(a.due, b.due));
  });

  app.delete('/api/files/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm
      .delete(files)
      .where(and(eq(files.id, request.params.id)))
      .returning()
      .get();
    if (!row) throw notFound('file');
    await removeFile(row);
    return reply.code(204).send();
  });
}
