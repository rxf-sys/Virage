import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { and, asc, desc, eq, isNotNull, ne } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Orm } from '../db/client.js';
import { files, type FileRow, vehicles } from '../db/schema.js';
import { newId } from '../ids.js';
import { compareDue, computeDue, todayIso } from '../maintenance.js';
import { vehicleLabel } from './vehicles.js';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, { kind: FileRow['kind']; ext: string }> = {
  'image/jpeg': { kind: 'photo', ext: '.jpg' },
  'image/png': { kind: 'photo', ext: '.png' },
  'image/webp': { kind: 'photo', ext: '.webp' },
  'image/heic': { kind: 'photo', ext: '.heic' },
  'application/pdf': { kind: 'document', ext: '.pdf' },
  'model/gltf-binary': { kind: 'model', ext: '.glb' },
};

/** Browsers rarely know the glTF MIME type, so binary uploads named *.glb count as models. */
function resolveType(mimetype: string, filename: string) {
  const known = ALLOWED_TYPES[mimetype];
  if (known) return known;
  const generic = mimetype === 'application/octet-stream' || mimetype === '';
  return generic && filename.toLowerCase().endsWith('.glb') ? ALLOWED_TYPES['model/gltf-binary'] : undefined;
}

/** Binary glTF files start with the ASCII magic "glTF". */
async function isGlb(filePath: string) {
  const handle = await fs.open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(4), 0, 4, 0);
    return bytesRead === 4 && buffer.toString('latin1') === 'glTF';
  } finally {
    await handle.close();
  }
}

export const DOCUMENT_CATEGORIES = ['registration', 'approval', 'invoice', 'inspection', 'insurance', 'other'] as const;
type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** Due status of a document's expiry date; null when it has none. */
export const expiryDue = (expiresOn: string | null, today = todayIso()) =>
  expiresOn
    ? computeDue({ intervalMonths: null, intervalKm: null, lastDoneDate: null, lastDoneKm: null, dueDate: expiresOn, dueKm: null }, null, today)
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
}

export async function fileRoutes(app: FastifyInstance, { orm, uploadsDir }: FileRouteOptions) {
  const storagePath = (row: Pick<FileRow, 'vehicleId' | 'storageName'>) => path.join(uploadsDir, row.vehicleId, row.storageName);

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/files', async (request, reply) => {
    const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });
    const rows = orm.select().from(files).where(eq(files.vehicleId, vehicle.id)).orderBy(desc(files.createdAt)).all();
    return rows.map(toFileDto);
  });

  app.post<{ Params: { id: string }; Querystring: { category?: DocumentCategory; kind?: 'sideview' } }>(
    '/api/vehicles/:id/files',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: {
            category: { type: 'string', enum: [...DOCUMENT_CATEGORIES] },
            /** Store an image as the vehicle's 2D side view instead of a photo. */
            kind: { type: 'string', enum: ['sideview'] },
          },
        },
      },
    },
    async (request, reply) => {
      const vehicle = orm.select().from(vehicles).where(eq(vehicles.id, request.params.id)).get();
      if (!vehicle) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });

      const upload = await request.file({ limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
      if (!upload) return reply.code(400).send({ error: 'Bad Request', message: 'no file in request' });

      const resolved = resolveType(upload.mimetype, upload.filename);
      if (!resolved) {
        upload.file.resume();
        return reply.code(415).send({ error: 'Unsupported Media Type', message: `unsupported file type: ${upload.mimetype}` });
      }
      const asSideView = request.query.kind === 'sideview';
      if (asSideView && (resolved.kind !== 'photo' || upload.mimetype === 'image/heic')) {
        upload.file.resume();
        return reply.code(415).send({ error: 'Unsupported Media Type', message: 'a side view must be a JPEG, PNG or WebP image' });
      }
      const type = asSideView ? { ...resolved, kind: 'sideview' as const } : resolved;

      const id = newId();
      const storageName = `${id}${type.ext}`;
      const dir = path.join(uploadsDir, vehicle.id);
      const target = path.join(dir, storageName);
      await fs.mkdir(dir, { recursive: true });
      try {
        await pipeline(upload.file, createWriteStream(target));
      } catch (error) {
        await fs.rm(target, { force: true });
        throw error;
      }
      if (upload.file.truncated) {
        await fs.rm(target, { force: true });
        return reply.code(413).send({ error: 'Payload Too Large', message: `files are limited to ${MAX_UPLOAD_BYTES} bytes` });
      }

      if (type.kind === 'model' && !(await isGlb(target))) {
        await fs.rm(target, { force: true });
        return reply.code(415).send({ error: 'Unsupported Media Type', message: 'not a binary glTF (.glb) file' });
      }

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
          mimeType: type.kind === 'model' ? 'model/gltf-binary' : upload.mimetype,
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
        await Promise.all(previous.map((old) => fs.rm(storagePath(old), { force: true })));
      }
      return reply.code(201).send(toFileDto(row));
    },
  );

  app.get<{ Params: { id: string } }>('/api/files/:id', async (request, reply) => {
    const row = orm.select().from(files).where(eq(files.id, request.params.id)).get();
    if (!row) return reply.code(404).send({ error: 'Not Found', message: 'file not found' });
    const filePath = storagePath(row);
    try {
      await fs.access(filePath);
    } catch {
      request.log.error({ fileId: row.id }, 'stored file missing on disk');
      return reply.code(404).send({ error: 'Not Found', message: 'file content missing' });
    }
    return reply
      .type(row.mimeType)
      .header('content-length', row.sizeBytes)
      .header('cache-control', 'private, max-age=31536000, immutable')
      .header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(row.originalName)}`)
      .send(createReadStream(filePath));
  });

  app.patch<{ Params: { id: string }; Body: { category?: DocumentCategory; expiresOn?: string | null } }>(
    '/api/files/:id',
    {
      schema: {
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: {
            category: { type: 'string', enum: [...DOCUMENT_CATEGORIES] },
            expiresOn: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
          },
        },
      },
    },
    async (request, reply) => {
      const row = orm.select().from(files).where(eq(files.id, request.params.id)).get();
      if (!row) return reply.code(404).send({ error: 'Not Found', message: 'file not found' });
      if (row.kind !== 'document') return reply.code(400).send({ error: 'Bad Request', message: 'only documents have a category and expiry date' });
      const updated = orm.update(files).set(request.body).where(eq(files.id, row.id)).returning().get();
      return toFileDto(updated);
    },
  );

  /** Documents with an expiry date across all vehicles, most urgent first. */
  app.get('/api/documents/expiring', async () => {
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

  app.delete<{ Params: { id: string } }>('/api/files/:id', async (request, reply) => {
    const row = orm.delete(files).where(and(eq(files.id, request.params.id))).returning().get();
    if (!row) return reply.code(404).send({ error: 'Not Found', message: 'file not found' });
    await fs.rm(storagePath(row), { force: true });
    return reply.code(204).send();
  });
}
