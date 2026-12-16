import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Db, Orm } from '../db/client.js';
import {
  files,
  parts,
  type ReminderRow,
  reminders,
  SERVICE_TYPES,
  type ServiceEntryRow,
  serviceEntries,
  type VehicleRow,
  vehicles,
} from '../db/schema.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { compareDue, computeDue, todayIso } from '../maintenance.js';
import { vehicleLabel } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const nullableString = (maxLength: number) => ({ anyOf: [{ type: 'string', maxLength }, { type: 'null' }] });
const nullableInt = (minimum: number, maximum: number) => ({
  anyOf: [{ type: 'integer', minimum, maximum }, { type: 'null' }],
});
const nullableDate = { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] };

const serviceProperties = {
  type: { type: 'string', enum: SERVICE_TYPES },
  title: { type: 'string', minLength: 1, maxLength: 120 },
  date: { type: 'string', format: 'date' },
  mileageKm: nullableInt(0, 3_000_000),
  costCents: nullableInt(0, 100_000_000),
  workshop: nullableString(120),
  notes: nullableString(5000),
  fileId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
} as const;

const reminderProperties = {
  type: { type: 'string', enum: SERVICE_TYPES },
  title: { type: 'string', minLength: 1, maxLength: 120 },
  intervalMonths: nullableInt(1, 240),
  intervalKm: nullableInt(100, 1_000_000),
  lastDoneDate: nullableDate,
  lastDoneKm: nullableInt(0, 3_000_000),
  dueDate: nullableDate,
  dueKm: nullableInt(0, 3_000_000),
  notes: nullableString(5000),
} as const;

const SERVICE_LOGGED_FIELDS = Object.keys(serviceProperties);
const REMINDER_LOGGED_FIELDS = Object.keys(reminderProperties);

type ServiceInput = Partial<Omit<ServiceEntryRow, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;
type ReminderInput = Partial<Omit<ReminderRow, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;

/** Trims strings and turns blank optional strings into null. */
function clean<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = typeof value === 'string' ? value.trim() || null : value;
  }
  return out as T;
}

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });
const badRequest = (reply: FastifyReply, message: string) => reply.code(400).send({ error: 'Bad Request', message });

/** Reminders that a service of this type completes. Generic types never complete a reminder. */
const COMPLETES_REMINDERS = (type: string) => type !== 'repair' && type !== 'other';

export interface CostSummary {
  totalServiceCents: number;
  totalPartsCents: number;
  byYear: { year: number; serviceCents: number; partsCents: number }[];
  byServiceType: { type: string; cents: number }[];
}

/** Service costs by entry date and parts (ordered or installed) by install date, else creation date. */
export function summarizeCosts(
  entries: Pick<ServiceEntryRow, 'date' | 'type' | 'costCents'>[],
  partRows: { status: string; priceCents: number | null; quantity: number; installedAt: string | null; createdAt: string }[],
): CostSummary {
  const years = new Map<number, { serviceCents: number; partsCents: number }>();
  const types = new Map<string, number>();
  const yearOf = (iso: string) => Number(iso.slice(0, 4));
  const bucket = (year: number) => {
    let entry = years.get(year);
    if (!entry) {
      entry = { serviceCents: 0, partsCents: 0 };
      years.set(year, entry);
    }
    return entry;
  };
  let totalServiceCents = 0;
  let totalPartsCents = 0;
  for (const e of entries) {
    const cents = e.costCents ?? 0;
    if (cents === 0) continue;
    totalServiceCents += cents;
    bucket(yearOf(e.date)).serviceCents += cents;
    types.set(e.type, (types.get(e.type) ?? 0) + cents);
  }
  for (const p of partRows) {
    if (p.status !== 'ordered' && p.status !== 'installed') continue;
    const cents = (p.priceCents ?? 0) * p.quantity;
    if (cents === 0) continue;
    totalPartsCents += cents;
    bucket(yearOf(p.installedAt ?? p.createdAt)).partsCents += cents;
  }
  return {
    totalServiceCents,
    totalPartsCents,
    byYear: [...years.entries()].sort(([a], [b]) => b - a).map(([year, v]) => ({ year, ...v })),
    byServiceType: [...types.entries()].sort(([, a], [, b]) => b - a).map(([type, cents]) => ({ type, cents })),
  };
}

export async function maintenanceRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  const findVehicle = (db: Db, id: string) => db.select().from(vehicles).where(eq(vehicles.id, id)).get();

  const reminderDto = (row: ReminderRow, vehicle: VehicleRow | undefined, today: string) => ({
    ...row,
    vehicleLabel: vehicle ? vehicleLabel(vehicle) : '',
    due: computeDue(row, vehicle?.mileageKm ?? null, today),
  });

  const sortedReminders = (rows: ReminderRow[], vehicleRows: VehicleRow[]) => {
    const byId = new Map(vehicleRows.map((v) => [v.id, v]));
    const today = todayIso();
    return rows.map((r) => reminderDto(r, byId.get(r.vehicleId), today)).sort((a, b) => compareDue(a.due, b.due));
  };

  /** Checks that a referenced file is a document of the same vehicle. */
  const fileBelongs = (vehicleId: string, fileId: string | null | undefined) =>
    fileId == null ||
    orm
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.id, fileId), eq(files.vehicleId, vehicleId)))
      .get() !== undefined;

  /** Applies a service entry: completes matching reminders and raises the vehicle mileage. */
  function applyService(tx: Db, entry: ServiceEntryRow) {
    if (COMPLETES_REMINDERS(entry.type)) {
      const matching = tx
        .select()
        .from(reminders)
        .where(and(eq(reminders.vehicleId, entry.vehicleId), eq(reminders.type, entry.type)))
        .all();
      for (const reminder of matching) {
        if (reminder.lastDoneDate && reminder.lastDoneDate > entry.date) continue;
        const after = tx
          .update(reminders)
          .set({ lastDoneDate: entry.date, lastDoneKm: entry.mileageKm ?? reminder.lastDoneKm, updatedAt: now })
          .where(eq(reminders.id, reminder.id))
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: entry.vehicleId,
          entity: 'reminder',
          entityId: reminder.id,
          action: 'update',
          label: reminder.title,
          diff: diffFields(reminder, after, ['lastDoneDate', 'lastDoneKm']),
        });
      }
    }
    const vehicle = findVehicle(tx, entry.vehicleId);
    if (vehicle && entry.mileageKm !== null && (vehicle.mileageKm === null || entry.mileageKm > vehicle.mileageKm)) {
      tx.update(vehicles).set({ mileageKm: entry.mileageKm, updatedAt: now }).where(eq(vehicles.id, vehicle.id)).run();
      recordChange(tx, {
        vehicleId: vehicle.id,
        entity: 'vehicle',
        entityId: vehicle.id,
        action: 'update',
        label: vehicleLabel(vehicle),
        diff: { mileageKm: [vehicle.mileageKm, entry.mileageKm] },
      });
    }
  }

  // Service book

  app.get<{ Querystring: { limit?: number } }>(
    '/api/service',
    { schema: { querystring: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 500, default: 50 } } } } },
    async (request) => {
      const rows = orm
        .select()
        .from(serviceEntries)
        .orderBy(desc(serviceEntries.date), desc(serviceEntries.createdAt))
        .limit(request.query.limit ?? 50)
        .all();
      const vehicleRows = orm.select().from(vehicles).all();
      const labels = new Map(vehicleRows.map((v) => [v.id, vehicleLabel(v)]));
      return rows.map((r) => ({ ...r, vehicleLabel: labels.get(r.vehicleId) ?? '' }));
    },
  );

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/service', async (request, reply) => {
    if (!findVehicle(orm, request.params.id)) return notFound(reply, 'vehicle');
    return orm
      .select()
      .from(serviceEntries)
      .where(eq(serviceEntries.vehicleId, request.params.id))
      .orderBy(desc(serviceEntries.date), desc(serviceEntries.createdAt))
      .all();
  });

  app.post<{ Params: { id: string }; Body: ServiceInput }>(
    '/api/vehicles/:id/service',
    {
      schema: {
        body: { type: 'object', required: ['type', 'title', 'date'], additionalProperties: false, properties: serviceProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (!input.title) return badRequest(reply, 'title must not be blank');
      const vehicleId = request.params.id;
      if (!findVehicle(orm, vehicleId)) return notFound(reply, 'vehicle');
      if (!fileBelongs(vehicleId, input.fileId)) return badRequest(reply, 'fileId is not a file of this vehicle');
      const entry = orm.transaction((tx) => {
        const row = tx
          .insert(serviceEntries)
          .values({ ...input, type: input.type!, title: input.title!, date: input.date!, id: newId(), vehicleId })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'service',
          entityId: row.id,
          action: 'create',
          label: row.title,
          diff: diffFields(null, row, SERVICE_LOGGED_FIELDS),
        });
        applyService(tx, row);
        return row;
      });
      return reply.code(201).send(entry);
    },
  );

  app.patch<{ Params: { id: string }; Body: ServiceInput }>(
    '/api/service/:id',
    { schema: { body: { type: 'object', minProperties: 1, additionalProperties: false, properties: serviceProperties } } },
    async (request, reply) => {
      const input = clean(request.body);
      if (input.title === null) return badRequest(reply, 'title must not be blank');
      const before = orm.select().from(serviceEntries).where(eq(serviceEntries.id, request.params.id)).get();
      if (!before) return notFound(reply, 'service entry');
      if (!fileBelongs(before.vehicleId, input.fileId)) return badRequest(reply, 'fileId is not a file of this vehicle');
      return orm.transaction((tx) => {
        const after = tx
          .update(serviceEntries)
          .set({ ...input, updatedAt: now })
          .where(eq(serviceEntries.id, before.id))
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'service',
          entityId: after.id,
          action: 'update',
          label: after.title,
          diff: diffFields(before, after, SERVICE_LOGGED_FIELDS),
        });
        return after;
      });
    },
  );

  app.delete<{ Params: { id: string } }>('/api/service/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(serviceEntries).where(eq(serviceEntries.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'service',
          entityId: row.id,
          action: 'delete',
          label: row.title,
          diff: diffFields(row, null, SERVICE_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'service entry');
    return reply.code(204).send();
  });

  // Reminders

  app.get('/api/reminders', async () =>
    sortedReminders(orm.select().from(reminders).all(), orm.select().from(vehicles).all()),
  );

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/reminders', async (request, reply) => {
    const vehicle = findVehicle(orm, request.params.id);
    if (!vehicle) return notFound(reply, 'vehicle');
    const rows = orm.select().from(reminders).where(eq(reminders.vehicleId, vehicle.id)).orderBy(asc(reminders.createdAt)).all();
    return sortedReminders(rows, [vehicle]);
  });

  app.post<{ Params: { id: string }; Body: ReminderInput }>(
    '/api/vehicles/:id/reminders',
    {
      schema: {
        body: { type: 'object', required: ['type', 'title'], additionalProperties: false, properties: reminderProperties },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      if (!input.title) return badRequest(reply, 'title must not be blank');
      const vehicle = findVehicle(orm, request.params.id);
      if (!vehicle) return notFound(reply, 'vehicle');
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(reminders)
          .values({ ...input, type: input.type!, title: input.title!, id: newId(), vehicleId: vehicle.id })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: vehicle.id,
          entity: 'reminder',
          entityId: created.id,
          action: 'create',
          label: created.title,
          diff: diffFields(null, created, REMINDER_LOGGED_FIELDS),
        });
        return created;
      });
      return reply.code(201).send(reminderDto(row, vehicle, todayIso()));
    },
  );

  app.patch<{ Params: { id: string }; Body: ReminderInput }>(
    '/api/reminders/:id',
    { schema: { body: { type: 'object', minProperties: 1, additionalProperties: false, properties: reminderProperties } } },
    async (request, reply) => {
      const input = clean(request.body);
      if (input.title === null) return badRequest(reply, 'title must not be blank');
      const row = orm.transaction((tx) => {
        const before = tx.select().from(reminders).where(eq(reminders.id, request.params.id)).get();
        if (!before) return undefined;
        const after = tx.update(reminders).set({ ...input, updatedAt: now }).where(eq(reminders.id, before.id)).returning().get();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'reminder',
          entityId: after.id,
          action: 'update',
          label: after.title,
          diff: diffFields(before, after, REMINDER_LOGGED_FIELDS),
        });
        return after;
      });
      if (!row) return notFound(reply, 'reminder');
      return reminderDto(row, findVehicle(orm, row.vehicleId), todayIso());
    },
  );

  app.delete<{ Params: { id: string } }>('/api/reminders/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(reminders).where(eq(reminders.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'reminder',
          entityId: row.id,
          action: 'delete',
          label: row.title,
          diff: diffFields(row, null, REMINDER_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'reminder');
    return reply.code(204).send();
  });

  // Costs

  const costsFor = (vehicleIds: string[]) =>
    summarizeCosts(
      vehicleIds.length ? orm.select().from(serviceEntries).where(inArray(serviceEntries.vehicleId, vehicleIds)).all() : [],
      vehicleIds.length ? orm.select().from(parts).where(inArray(parts.vehicleId, vehicleIds)).all() : [],
    );

  app.get('/api/costs', async () => costsFor(orm.select({ id: vehicles.id }).from(vehicles).all().map((v) => v.id)));

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/costs', async (request, reply) => {
    if (!findVehicle(orm, request.params.id)) return notFound(reply, 'vehicle');
    return costsFor([request.params.id]);
  });
}
