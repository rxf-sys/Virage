import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { type LogRow, logs, vehicles, versions } from '../db/schema.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { decodeLog, LogParseError, parseVcdsCsv } from '../vcds.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const LOGGED_FIELDS = ['title', 'notes', 'versionId'];

/** Everything but the (large) series data and the storage name. */
export function toLogSummary(row: LogRow) {
  return {
    id: row.id,
    vehicleId: row.vehicleId,
    versionId: row.versionId,
    title: row.title,
    notes: row.notes,
    format: row.format,
    recordedAt: row.recordedAt,
    source: row.source,
    originalName: row.originalName,
    sizeBytes: row.sizeBytes,
    durationS: row.durationS,
    sampleCount: row.sampleCount,
    channels: row.channels,
    markers: row.markers,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    fileUrl: `/api/logs/${row.id}/file`,
  };
}

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });
const badRequest = (reply: FastifyReply, message: string) => reply.code(400).send({ error: 'Bad Request', message });

interface LogRouteOptions {
  orm: Orm;
  uploadsDir: string;
}

export async function logRoutes(app: FastifyInstance, { orm, uploadsDir }: LogRouteOptions) {
  const storagePath = (row: Pick<LogRow, 'vehicleId' | 'storageName'>) => path.join(uploadsDir, row.vehicleId, 'logs', row.storageName);
  const versionBelongs = (vehicleId: string, versionId: string | null | undefined) =>
    versionId == null ||
    orm
      .select({ id: versions.id })
      .from(versions)
      .where(and(eq(versions.id, versionId), eq(versions.vehicleId, vehicleId)))
      .get() !== undefined;

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/logs', async (request, reply) => {
    const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    const rows = orm
      .select()
      .from(logs)
      .where(eq(logs.vehicleId, vehicle.id))
      .orderBy(desc(sql`coalesce(${logs.recordedAt}, ${logs.createdAt})`))
      .all();
    return rows.map(toLogSummary);
  });

  app.post<{ Params: { id: string }; Querystring: { title?: string; versionId?: string } }>(
    '/api/vehicles/:id/logs',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { title: { type: 'string', maxLength: 120 }, versionId: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request, reply) => {
      const vehicleId = request.params.id;
      const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, vehicleId)).get();
      if (!vehicle) return notFound(reply, 'vehicle');
      if (!versionBelongs(vehicleId, request.query.versionId)) return badRequest(reply, 'versionId is not a version of this vehicle');
      if (!request.isMultipart()) return badRequest(reply, 'expected multipart/form-data');

      const upload = await request.file();
      if (!upload) return badRequest(reply, 'no file uploaded');
      if (!/\.csv$/i.test(upload.filename)) {
        upload.file.resume();
        return reply.code(415).send({ error: 'Unsupported Media Type', message: 'Bitte eine VCDS-Logdatei (.csv) hochladen.' });
      }
      const buffer = await upload.toBuffer();

      let parsed;
      try {
        parsed = parseVcdsCsv(decodeLog(buffer));
      } catch (error) {
        if (error instanceof LogParseError) {
          return reply.code(422).send({ error: 'Unprocessable Entity', message: error.message });
        }
        throw error;
      }

      const id = newId();
      const storageName = `${id}.csv`;
      const dir = path.join(uploadsDir, vehicleId, 'logs');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, storageName), buffer);

      const title = request.query.title?.trim() || upload.filename.replace(/\.csv$/i, '');
      try {
        const row = orm.transaction((tx) => {
          const created = tx
            .insert(logs)
            .values({
              id,
              vehicleId,
              versionId: request.query.versionId ?? null,
              title,
              format: 'vcds',
              recordedAt: parsed.recordedAt,
              source: parsed.source,
              originalName: upload.filename,
              storageName,
              sizeBytes: buffer.length,
              durationS: parsed.durationS,
              sampleCount: parsed.sampleCount,
              channels: parsed.channels,
              series: parsed.series,
              markers: parsed.markers,
            })
            .returning()
            .get();
          recordChange(tx, {
            vehicleId,
            entity: 'log',
            entityId: created.id,
            action: 'create',
            label: created.title,
            diff: diffFields(null, created, LOGGED_FIELDS),
          });
          return created;
        });
        return reply.code(201).send(toLogSummary(row));
      } catch (error) {
        // Do not leave an orphaned file behind when the row could not be written.
        await fs.rm(path.join(dir, storageName), { force: true });
        throw error;
      }
    },
  );

  app.get<{ Params: { id: string } }>('/api/logs/:id', async (request, reply) => {
    const row = orm.select().from(logs).where(eq(logs.id, request.params.id)).get();
    if (!row) return notFound(reply, 'log');
    return { ...toLogSummary(row), series: row.series };
  });

  app.get<{ Params: { id: string } }>('/api/logs/:id/file', async (request, reply) => {
    const row = orm.select().from(logs).where(eq(logs.id, request.params.id)).get();
    if (!row) return notFound(reply, 'log');
    const safeName = row.originalName.replace(/[^\w.\- ]/g, '_');
    return reply
      .type('text/csv')
      .header('content-disposition', `attachment; filename="${safeName}"`)
      .send(createReadStream(storagePath(row)));
  });

  app.patch<{ Params: { id: string }; Body: { title?: string; notes?: string | null; versionId?: string | null } }>(
    '/api/logs/:id',
    {
      schema: {
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: {
            title: { type: 'string', minLength: 1, maxLength: 120 },
            notes: { anyOf: [{ type: 'string', maxLength: 5000 }, { type: 'null' }] },
            versionId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
          },
        },
      },
    },
    async (request, reply) => {
      const before = orm.select().from(logs).where(eq(logs.id, request.params.id)).get();
      if (!before) return notFound(reply, 'log');
      const { title, notes, versionId } = request.body;
      if (title !== undefined && !title.trim()) return badRequest(reply, 'title must not be blank');
      if (!versionBelongs(before.vehicleId, versionId)) return badRequest(reply, 'versionId is not a version of this vehicle');
      const after = orm.transaction((tx) => {
        const row = tx
          .update(logs)
          .set({
            ...(title !== undefined ? { title: title.trim() } : {}),
            ...(notes !== undefined ? { notes: notes?.trim() || null } : {}),
            ...(versionId !== undefined ? { versionId } : {}),
            updatedAt: now,
          })
          .where(eq(logs.id, before.id))
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'log',
          entityId: row.id,
          action: 'update',
          label: row.title,
          diff: diffFields(before, row, LOGGED_FIELDS),
        });
        return row;
      });
      return toLogSummary(after);
    },
  );

  app.delete<{ Params: { id: string } }>('/api/logs/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(logs).where(eq(logs.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'log',
          entityId: row.id,
          action: 'delete',
          label: row.title,
          diff: diffFields(row, null, LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'log');
    await fs.rm(storagePath(deleted), { force: true });
    return reply.code(204).send();
  });
}
