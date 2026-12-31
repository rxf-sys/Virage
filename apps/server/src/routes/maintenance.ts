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
  serviceUpdate,
  todayIso,
  type VehicleCosts,
  type VehicleTag,
} from '@virage/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { readCosts } from '../costs.js';
import type { Db, Orm } from '../db/client.js';
import {
  fixedCosts,
  files,
  fuelEntries,
  type ReminderRow,
  reminders,
  type ServiceEntryRow,
  serviceEntries,
  type VehicleRow,
  vehicles,
} from '../db/schema.js';
import { badRequest, conflict, notFound } from '../errors.js';
import { computeRunningCosts } from '../fixedCosts.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { compareDue, computeDue } from '../maintenance.js';
import { expectedDate, type Reading, readReadings } from '../mileage.js';
import type { App } from '../validation.js';
import { raiseMileage, requireVehicle, vehicleTag } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const SERVICE_LOGGED_FIELDS = Object.keys(serviceFields.shape);
const REMINDER_LOGGED_FIELDS = Object.keys(reminderFields.shape);

/** Whether a service of this type completes all reminders of the same type. Generic types only complete the one they were entered for. */
const COMPLETES_REMINDERS = (type: string) => type !== 'repair' && type !== 'other';

export async function maintenanceRoutes(app: App, { orm }: { orm: Orm }) {
  const tagOf = (vehicle: VehicleRow | undefined): VehicleTag => (vehicle ? vehicleTag(vehicle) : { vehicleLabel: '', vehiclePlate: null });

  /** Reminders of any vehicles, most urgent first. */
  function toReminders(rows: ReminderRow[], vehicleRows: VehicleRow[]): Reminder[] {
    const today = todayIso();
    const byId = new Map(vehicleRows.map((v) => [v.id, v]));
    const readings = new Map<string, Reading[]>();
    const readingsOf = (vehicle: VehicleRow) => {
      const known = readings.get(vehicle.id) ?? readReadings(orm, vehicle);
      readings.set(vehicle.id, known);
      return known;
    };
    return rows
      .map((row) => {
        const vehicle = byId.get(row.vehicleId);
        const due = computeDue(row, vehicle?.mileageKm ?? null, today);
        const expected = vehicle && due.nextKm !== null ? expectedDate(due.nextKm, readingsOf(vehicle), today) : null;
        return { ...row, ...tagOf(vehicle), due, expectedDate: expected };
      })
      .sort((a, b) => compareDue(a.due, b.due));
  }

  /** Checks that a referenced file is a document of the same vehicle. */
  const fileBelongs = (vehicleId: string, fileId: string | null | undefined) =>
    fileId == null ||
    orm
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.id, fileId), eq(files.vehicleId, vehicleId)))
      .get() !== undefined;

  /** Applies a service entry: completes the reminder it was entered for, else those of its type, and raises the vehicle mileage. */
  function applyService(tx: Db, entry: ServiceEntryRow, reminderId?: string) {
    if (reminderId || COMPLETES_REMINDERS(entry.type)) {
      const matching = tx
        .select()
        .from(reminders)
        .where(and(eq(reminders.vehicleId, entry.vehicleId), reminderId ? eq(reminders.id, reminderId) : eq(reminders.type, entry.type)))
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
    raiseMileage(tx, entry.vehicleId, entry.mileageKm);
  }

  // Service book

  app.get('/api/service', { schema: { querystring: serviceQuery } }, async (request): Promise<ServiceEntry[]> => {
    const rows = orm
      .select()
      .from(serviceEntries)
      .orderBy(desc(serviceEntries.date), desc(serviceEntries.createdAt))
      .limit(request.query.limit ?? 50)
      .all();
    const byId = new Map(orm.select().from(vehicles).all().map((v) => [v.id, v]));
    return rows.map((r) => ({ ...r, ...tagOf(byId.get(r.vehicleId)) }));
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
      const { reminderId, ...input } = request.body;
      const vehicleId = request.params.id;
      requireVehicle(orm, vehicleId);
      const known = input.id && orm.select().from(serviceEntries).where(eq(serviceEntries.id, input.id)).get();
      if (known) {
        if (known.vehicleId !== vehicleId) throw conflict('id is taken');
        return known;
      }
      if (!fileBelongs(vehicleId, input.fileId)) throw badRequest('fileId is not a file of this vehicle');
      const entry = orm.transaction((tx) => {
        const row = tx
          .insert(serviceEntries)
          .values({ ...input, type: input.type!, title: input.title!, date: input.date!, id: input.id ?? newId(), vehicleId })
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
        applyService(tx, row, reminderId);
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
    async (): Promise<Reminder[]> => toReminders(orm.select().from(reminders).all(), orm.select().from(vehicles).all()),
  );

  app.get('/api/vehicles/:id/reminders', { schema: { params: idParams } }, async (request): Promise<Reminder[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const rows = orm.select().from(reminders).where(eq(reminders.vehicleId, vehicle.id)).orderBy(asc(reminders.createdAt)).all();
    return toReminders(rows, [vehicle]);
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
      return toReminders([row], [vehicle])[0]!;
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
    return toReminders([row], [requireVehicle(orm, row.vehicleId)])[0]!;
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

  app.get('/api/costs', async (): Promise<CostSummary> => readCosts(orm, todayIso()));

  app.get('/api/vehicles/:id/costs', { schema: { params: idParams } }, async (request): Promise<VehicleCosts> => {
    const { id } = request.params;
    requireVehicle(orm, id);
    const service = orm.select().from(serviceEntries).where(eq(serviceEntries.vehicleId, id)).all();
    const fixed = orm.select().from(fixedCosts).where(eq(fixedCosts.vehicleId, id)).all();
    const fuel = orm.select().from(fuelEntries).where(eq(fuelEntries.vehicleId, id)).all();
    return { ...readCosts(orm, todayIso(), id), running: computeRunningCosts(fuel, service, fixed) };
  });
}
