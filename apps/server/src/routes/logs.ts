import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { type LogRow, logs, vehicles, versions } from '../db/schema.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { analysePerformance } from '../performance.js';
import { decodeLog, LogParseError, type ParsedLog, parseVcdsCsv, type RecordedChannel, toVcdsCsv } from '../vcds.js';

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

  /** Writes the CSV next to the vehicle's files and the parsed log to the database (and change log). */
  async function storeLog(input: {
    vehicleId: string;
    versionId: string | null;
    title: string;
    format: LogRow['format'];
    originalName: string;
    buffer: Buffer;
    parsed: ParsedLog;
    source: string | null;
  }): Promise<LogRow> {
    const { vehicleId, parsed } = input;
    const id = newId();
    const storageName = `${id}.csv`;
    const dir = path.join(uploadsDir, vehicleId, 'logs');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, storageName), input.buffer);
    try {
      return orm.transaction((tx) => {
        const created = tx
          .insert(logs)
          .values({
            id,
            vehicleId,
            versionId: input.versionId,
            title: input.title,
            format: input.format,
            recordedAt: parsed.recordedAt,
            source: input.source,
            originalName: input.originalName,
            storageName,
            sizeBytes: input.buffer.length,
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
    } catch (error) {
      // Do not leave an orphaned file behind when the row could not be written.
      await fs.rm(path.join(dir, storageName), { force: true });
      throw error;
    }
  }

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

      const title = request.query.title?.trim() || upload.filename.replace(/\.csv$/i, '');
      const row = await storeLog({
        vehicleId,
        versionId: request.query.versionId ?? null,
        title,
        format: 'vcds',
        originalName: upload.filename,
        buffer,
        parsed,
        source: parsed.source,
      });
      return reply.code(201).send(toLogSummary(row));
    },
  );

  app.post<{
    Params: { id: string };
    Body: {
      title: string;
      versionId?: string | null;
      recordedAt: string;
      source: string;
      channels: RecordedChannel[];
      series: [number[], number[]][];
    };
  }>(
    '/api/vehicles/:id/logs/recorded',
    {
      bodyLimit: 25 * 1024 * 1024,
      schema: {
        body: {
          type: 'object',
          required: ['title', 'recordedAt', 'source', 'channels', 'series'],
          additionalProperties: false,
          properties: {
            title: { type: 'string', minLength: 1, maxLength: 120 },
            versionId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
            recordedAt: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}' },
            source: { type: 'string', maxLength: 120 },
            channels: {
              type: 'array',
              minItems: 1,
              maxItems: 64,
              items: {
                type: 'object',
                required: ['name', 'unit'],
                additionalProperties: false,
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 80 },
                  unit: { anyOf: [{ type: 'string', maxLength: 20 }, { type: 'null' }] },
                },
              },
            },
            series: {
              type: 'array',
              maxItems: 64,
              items: {
                type: 'array',
                minItems: 2,
                maxItems: 2,
                items: { type: 'array', maxItems: 200_000, items: { type: 'number' } },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const vehicleId = request.params.id;
      const { title, versionId, recordedAt, source, channels, series } = request.body;
      const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, vehicleId)).get();
      if (!vehicle) return notFound(reply, 'vehicle');
      if (!title.trim()) return badRequest(reply, 'title must not be blank');
      if (!versionBelongs(vehicleId, versionId)) return badRequest(reply, 'versionId is not a version of this vehicle');
      if (series.length !== channels.length) return badRequest(reply, 'series must have one entry per channel');
      if (series.some(([t, v]) => t.length !== v.length)) return badRequest(reply, 'times and values must have the same length');

      const csv = toVcdsCsv(recordedAt, source, channels, series);
      let parsed: ParsedLog;
      try {
        parsed = parseVcdsCsv(csv);
      } catch (error) {
        if (error instanceof LogParseError) {
          return reply.code(422).send({ error: 'Unprocessable Entity', message: error.message });
        }
        throw error;
      }
      const row = await storeLog({
        vehicleId,
        versionId: versionId ?? null,
        title: title.trim(),
        format: 'obd',
        originalName: `${recordedAt.slice(0, 19).replace(/[T:]/g, '-')}-live.csv`,
        buffer: Buffer.from(csv, 'utf8'),
        parsed,
        source: source || null,
      });
      return reply.code(201).send(toLogSummary(row));
    },
  );

  /** Acceleration runs of every log of a vehicle, for comparing versions. */
  app.get<{ Params: { id: string } }>('/api/vehicles/:id/performance', async (request, reply) => {
    const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    const rows = orm
      .select()
      .from(logs)
      .where(eq(logs.vehicleId, vehicle.id))
      .orderBy(desc(sql`coalesce(${logs.recordedAt}, ${logs.createdAt})`))
      .all();
    return rows
      .map((row) => ({
        logId: row.id,
        title: row.title,
        versionId: row.versionId,
        recordedAt: row.recordedAt ?? row.createdAt,
        runs: analysePerformance(row.channels, row.series),
      }))
      .filter((entry) => entry.runs.length > 0);
  });

  app.get<{ Params: { id: string } }>('/api/logs/:id', async (request, reply) => {
    const row = orm.select().from(logs).where(eq(logs.id, request.params.id)).get();
    if (!row) return notFound(reply, 'log');
    return { ...toLogSummary(row), series: row.series, performance: analysePerformance(row.channels, row.series) };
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
