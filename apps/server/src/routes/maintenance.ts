import {
  type CostSummary,
  idParams,
  type Reminder,
  reminderCreate,
  reminderFields,
  reminderUpdate,
  serviceCreate,
  type ServiceEntry,
  serviceFields,
  serviceQuery,
  type ServiceType,
  serviceUpdate,
  type VehicleCosts,
} from '@virage/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db, Orm } from '../db/client.js';
import {
  type FixedCostRow,
  fixedCosts,
  files,
  fuelEntries,
  parts,
  type ReminderRow,
  reminders,
  type ServiceEntryRow,
  serviceEntries,
  type VehicleRow,
  vehicles,
} from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';
import { computeRunningCosts, paymentDates } from '../fixedCosts.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { compareDue, computeDue, todayIso } from '../maintenance.js';
import type { App } from '../validation.js';
import { requireVehicle, vehicleLabel } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const SERVICE_LOGGED_FIELDS = Object.keys(serviceFields.shape);
const REMINDER_LOGGED_FIELDS = Object.keys(reminderFields.shape);

/** Reminders that a service of this type completes. Generic types never complete a reminder. */
const COMPLETES_REMINDERS = (type: string) => type !== 'repair' && type !== 'other';

/** Service costs by entry date, parts (ordered or installed) by install date, else creation date, fixed costs by due date. */
export function summarizeCosts(
  entries: Pick<ServiceEntryRow, 'date' | 'type' | 'costCents'>[],
  partRows: { status: string; priceCents: number | null; quantity: number; installedAt: string | null; createdAt: string }[],
  fixedRows: Pick<FixedCostRow, 'amountCents' | 'intervalMonths' | 'startsOn' | 'endsOn'>[],
  today: string,
): CostSummary {
  const years = new Map<number, { serviceCents: number; partsCents: number; fixedCents: number }>();
  const types = new Map<ServiceType, number>();
  const yearOf = (iso: string) => Number(iso.slice(0, 4));
  const bucket = (year: number) => {
    let entry = years.get(year);
    if (!entry) {
      entry = { serviceCents: 0, partsCents: 0, fixedCents: 0 };
      years.set(year, entry);
    }
    return entry;
  };
  let totalServiceCents = 0;
  let totalPartsCents = 0;
  let totalFixedCents = 0;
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
  for (const cost of fixedRows) {
    if (cost.amountCents === 0) continue;
    for (const date of paymentDates(cost, today)) {
      totalFixedCents += cost.amountCents;
      bucket(yearOf(date)).fixedCents += cost.amountCents;
    }
  }
  return {
    totalServiceCents,
    totalPartsCents,
    totalFixedCents,
    byYear: [...years.entries()].sort(([a], [b]) => b - a).map(([year, v]) => ({ year, ...v })),
    byServiceType: [...types.entries()].sort(([, a], [, b]) => b - a).map(([type, cents]) => ({ type, cents })),
  };
}

export async function maintenanceRoutes(app: App, { orm }: { orm: Orm }) {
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

  app.get('/api/service', { schema: { querystring: serviceQuery } }, async (request): Promise<ServiceEntry[]> => {
    const rows = orm
      .select()
      .from(serviceEntries)
      .orderBy(desc(serviceEntries.date), desc(serviceEntries.createdAt))
      .limit(request.query.limit ?? 50)
      .all();
    const vehicleRows = orm.select().from(vehicles).all();
    const labels = new Map(vehicleRows.map((v) => [v.id, vehicleLabel(v)]));
    return rows.map((r) => ({ ...r, vehicleLabel: labels.get(r.vehicleId) ?? '' }));
  });

  app.get('/api/vehicles/:id/service', { schema: { params: idParams } }, async (request): Promise<ServiceEntry[]> => {
    requireVehicle(orm, request.params.id);
    return orm
      .select()
      .from(serviceEntries)
      .where(eq(serviceEntries.vehicleId, request.params.id))
      .orderBy(desc(serviceEntries.date), desc(serviceEntries.createdAt))
      .all();
  });

  app.post(
    '/api/vehicles/:id/service',
    { schema: { params: idParams, body: serviceCreate } },
    async (request, reply): Promise<ServiceEntry> => {
      const input = request.body;
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
      if (!fileBelongs(vehicleId, input.fileId)) throw badRequest('fileId is not a file of this vehicle');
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
      reply.code(201);
      return entry;
    },
  );

  app.patch('/api/service/:id', { schema: { params: idParams, body: serviceUpdate } }, async (request): Promise<ServiceEntry> => {
    const input = request.body;
    const before = orm.select().from(serviceEntries).where(eq(serviceEntries.id, request.params.id)).get();
    if (!before) throw notFound('service entry');
    if (!fileBelongs(before.vehicleId, input.fileId)) throw badRequest('fileId is not a file of this vehicle');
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
  });

  app.delete('/api/service/:id', { schema: { params: idParams } }, async (request, reply) => {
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
    if (!deleted) throw notFound('service entry');
    return reply.code(204).send();
  });

  // Reminders

  app.get(
    '/api/reminders',
    async (): Promise<Reminder[]> => sortedReminders(orm.select().from(reminders).all(), orm.select().from(vehicles).all()),
  );

  app.get('/api/vehicles/:id/reminders', { schema: { params: idParams } }, async (request): Promise<Reminder[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const rows = orm.select().from(reminders).where(eq(reminders.vehicleId, vehicle.id)).orderBy(asc(reminders.createdAt)).all();
    return sortedReminders(rows, [vehicle]);
  });

  app.post(
    '/api/vehicles/:id/reminders',
    { schema: { params: idParams, body: reminderCreate } },
    async (request, reply): Promise<Reminder> => {
      const input = request.body;
      const vehicle = requireVehicle(orm, request.params.id);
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
      reply.code(201);
      return reminderDto(row, vehicle, todayIso());
    },
  );

  app.patch('/api/reminders/:id', { schema: { params: idParams, body: reminderUpdate } }, async (request): Promise<Reminder> => {
    const input = request.body;
    const row = orm.transaction((tx) => {
      const before = tx.select().from(reminders).where(eq(reminders.id, request.params.id)).get();
      if (!before) return undefined;
      const after = tx
        .update(reminders)
        .set({ ...input, updatedAt: now })
        .where(eq(reminders.id, before.id))
        .returning()
        .get();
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
    if (!row) throw notFound('reminder');
    return reminderDto(row, findVehicle(orm, row.vehicleId), todayIso());
  });

  app.delete('/api/reminders/:id', { schema: { params: idParams } }, async (request, reply) => {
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
    if (!deleted) throw notFound('reminder');
    return reply.code(204).send();
  });

  // Costs

  app.get('/api/costs', async (): Promise<CostSummary> =>
    summarizeCosts(orm.select().from(serviceEntries).all(), orm.select().from(parts).all(), orm.select().from(fixedCosts).all(), todayIso()),
  );

  app.get('/api/vehicles/:id/costs', { schema: { params: idParams } }, async (request): Promise<VehicleCosts> => {
    const { id } = request.params;
    requireVehicle(orm, id);
    const service = orm.select().from(serviceEntries).where(eq(serviceEntries.vehicleId, id)).all();
    const fixed = orm.select().from(fixedCosts).where(eq(fixedCosts.vehicleId, id)).all();
    const fuel = orm.select().from(fuelEntries).where(eq(fuelEntries.vehicleId, id)).all();
    return {
      ...summarizeCosts(service, orm.select().from(parts).where(eq(parts.vehicleId, id)).all(), fixed, todayIso()),
      running: computeRunningCosts(fuel, service, fixed),
    };
  });
}
