import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { idParams, type LogDetail, type LogPerformance, type LogSummary, logUpdate, logUploadQuery, type PerformanceRun, recordingCreate } from '@virage/shared';
import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { type LogRow, logs, versions } from '../db/schema.js';
import { badRequest, HttpError, notFound } from '../errors.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { analysePerformance } from '../performance.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';
import { decodeLog, LogParseError, type ParsedLog, parseVcdsCsv, toVcdsCsv } from '../vcds.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const LOGGED_FIELDS = ['title', 'notes', 'versionId'];

/** The measurements of a drive take a megabyte or more, so only what shows them reads them. */
const { series: _series, ...summaryColumns } = getTableColumns(logs);
type LogSummaryRow = Omit<LogRow, 'series'>;

const newestFirst = desc(sql`coalesce(${logs.recordedAt}, ${logs.createdAt})`);

function toLogSummary(row: LogSummaryRow): LogSummary {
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

/** Parses a log; what is wrong with an unusable file goes back to the user. */
function parseLog(csv: string): ParsedLog {
  try {
    return parseVcdsCsv(csv);
  } catch (error) {
    if (error instanceof LogParseError) throw new HttpError(422, error.message, { cause: error });
    throw error;
  }
}

interface LogRouteOptions {
  orm: Orm;
  uploadsDir: string;
}

export async function logRoutes(app: App, { orm, uploadsDir }: LogRouteOptions) {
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
  }): Promise<LogSummaryRow> {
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
          .returning(summaryColumns)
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

  const findLog = (id: string): LogSummaryRow => {
    const row = orm.select(summaryColumns).from(logs).where(eq(logs.id, id)).get();
    if (!row) throw notFound('log');
    return row;
  };
  const listLogs = (vehicleId: string): LogSummaryRow[] =>
    orm.select(summaryColumns).from(logs).where(eq(logs.vehicleId, vehicleId)).orderBy(newestFirst).all();
  const readSeries = (id: string) => orm.select({ series: logs.series }).from(logs).where(eq(logs.id, id)).get()!.series;

  /** By log. The measurements never change, and finding the runs takes no time once they are read. */
  const knownRuns = new Map<string, PerformanceRun[]>();
  function runsOf({ id, channels }: LogSummaryRow): PerformanceRun[] {
    const runs = knownRuns.get(id) ?? analysePerformance(channels, readSeries(id));
    knownRuns.set(id, runs);
    return runs;
  }

  app.get('/api/vehicles/:id/logs', { schema: { params: idParams } }, async (request): Promise<LogSummary[]> =>
    listLogs(requireVehicle(orm, request.params.id).id).map(toLogSummary),
  );

  app.post(
    '/api/vehicles/:id/logs',
    { schema: { params: idParams, querystring: logUploadQuery } },
    async (request, reply): Promise<LogSummary> => {
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
      if (!versionBelongs(vehicleId, request.query.versionId)) throw badRequest('versionId is not a version of this vehicle');
      if (!request.isMultipart()) throw badRequest('expected multipart/form-data');

      const upload = await request.file();
      if (!upload) throw badRequest('no file uploaded');
      if (!/\.csv$/i.test(upload.filename)) {
        upload.file.resume();
        throw new HttpError(415, 'Bitte eine VCDS-Logdatei (.csv) hochladen.');
      }
      const buffer = await upload.toBuffer();

      const parsed = parseLog(decodeLog(buffer));

      const title = request.query.title || upload.filename.replace(/\.csv$/i, '');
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
      reply.code(201);
      return toLogSummary(row);
    },
  );

  app.post(
    '/api/vehicles/:id/logs/recorded',
    { bodyLimit: 25 * 1024 * 1024, schema: { params: idParams, body: recordingCreate } },
    async (request, reply): Promise<LogSummary> => {
      const vehicleId = request.params.id;
      const { title, versionId, recordedAt, source, channels, series } = request.body;
      requireVehicle(orm, vehicleId);
      if (!versionBelongs(vehicleId, versionId)) throw badRequest('versionId is not a version of this vehicle');

      const csv = toVcdsCsv(recordedAt, source, channels, series);
      const parsed = parseLog(csv);
      const row = await storeLog({
        vehicleId,
        versionId,
        title,
        format: 'obd',
        originalName: `${recordedAt.slice(0, 19).replace(/[T:]/g, '-')}-live.csv`,
        buffer: Buffer.from(csv, 'utf8'),
        parsed,
        source: source || null,
      });
      reply.code(201);
      return toLogSummary(row);
    },
  );

  /** Acceleration runs of every log of a vehicle, for comparing versions. */
  app.get('/api/vehicles/:id/performance', { schema: { params: idParams } }, async (request): Promise<LogPerformance[]> =>
    listLogs(requireVehicle(orm, request.params.id).id)
      .map((row) => ({
        logId: row.id,
        title: row.title,
        versionId: row.versionId,
        recordedAt: row.recordedAt ?? row.createdAt,
        runs: runsOf(row),
      }))
      .filter((entry) => entry.runs.length > 0),
  );

  app.get('/api/logs/:id', { schema: { params: idParams } }, async (request): Promise<LogDetail> => {
    const row = findLog(request.params.id);
    const series = readSeries(row.id);
    return { ...toLogSummary(row), series, performance: analysePerformance(row.channels, series) };
  });

  app.get('/api/logs/:id/file', { schema: { params: idParams } }, async (request, reply) => {
    const row = findLog(request.params.id);
    const safeName = row.originalName.replace(/[^\w.\- ]/g, '_');
    return reply
      .type('text/csv')
      .header('content-disposition', `attachment; filename="${safeName}"`)
      .send(createReadStream(storagePath(row)));
  });

  app.patch('/api/logs/:id', { schema: { params: idParams, body: logUpdate } }, async (request): Promise<LogSummary> => {
    const before = findLog(request.params.id);
    const { title, notes, versionId } = request.body;
    if (!versionBelongs(before.vehicleId, versionId)) throw badRequest('versionId is not a version of this vehicle');
    const after = orm.transaction((tx) => {
      const row = tx
        .update(logs)
        .set({
          ...(title !== undefined ? { title } : {}),
          ...(notes !== undefined ? { notes } : {}),
          ...(versionId !== undefined ? { versionId } : {}),
          updatedAt: now,
        })
        .where(eq(logs.id, before.id))
        .returning(summaryColumns)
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
  });

  app.delete('/api/logs/:id', { schema: { params: idParams } }, async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(logs).where(eq(logs.id, request.params.id)).returning(summaryColumns).get();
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
    if (!deleted) throw notFound('log');
    knownRuns.delete(deleted.id);
    await fs.rm(storagePath(deleted), { force: true });
    return reply.code(204).send();
  });
}
