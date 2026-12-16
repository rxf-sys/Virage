import { desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Db, Orm } from '../db/client.js';
import { type FuelEntryRow, fuelEntries, vehicles } from '../db/schema.js';
import { computeFuelStats } from '../fuel.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { vehicleLabel } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const fuelProperties = {
  date: { type: 'string', format: 'date' },
  mileageKm: { type: 'integer', minimum: 0, maximum: 3_000_000 },
  volumeMl: { type: 'integer', minimum: 1, maximum: 500_000 },
  totalCents: { type: 'integer', minimum: 0, maximum: 10_000_000 },
  fullTank: { type: 'boolean' },
  station: { anyOf: [{ type: 'string', maxLength: 120 }, { type: 'null' }] },
  notes: { anyOf: [{ type: 'string', maxLength: 5000 }, { type: 'null' }] },
} as const;

const FUEL_LOGGED_FIELDS = Object.keys(fuelProperties);

type FuelInput = Partial<Omit<FuelEntryRow, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;

/** Trims strings and turns blank optional strings into null. */
function clean<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = typeof value === 'string' ? value.trim() || null : value;
  }
  return out as T;
}

/** History label, e.g. "16.12.2026". */
const fuelLabel = (row: FuelEntryRow) => row.date.split('-').reverse().join('.');

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });

export async function fuelRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  const findVehicle = (db: Db, id: string) => db.select().from(vehicles).where(eq(vehicles.id, id)).get();

  /** Raises the vehicle's mileage when a fill shows a higher odometer reading. */
  function raiseMileage(tx: Db, entry: FuelEntryRow) {
    const vehicle = findVehicle(tx, entry.vehicleId);
    if (!vehicle || (vehicle.mileageKm !== null && entry.mileageKm <= vehicle.mileageKm)) return;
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

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/fuel', async (request, reply) => {
    if (!findVehicle(orm, request.params.id)) return notFound(reply, 'vehicle');
    const entries = orm
      .select()
      .from(fuelEntries)
      .where(eq(fuelEntries.vehicleId, request.params.id))
      .orderBy(desc(fuelEntries.mileageKm), desc(fuelEntries.date))
      .all();
    return { entries, stats: computeFuelStats(entries) };
  });

  app.post<{ Params: { id: string }; Body: FuelInput }>(
    '/api/vehicles/:id/fuel',
    {
      schema: {
        body: {
          type: 'object',
          required: ['date', 'mileageKm', 'volumeMl', 'totalCents'],
          additionalProperties: false,
          properties: fuelProperties,
        },
      },
    },
    async (request, reply) => {
      const input = clean(request.body);
      const vehicleId = request.params.id;
      if (!findVehicle(orm, vehicleId)) return notFound(reply, 'vehicle');
      const entry = orm.transaction((tx) => {
        const row = tx
          .insert(fuelEntries)
          .values({
            ...input,
            date: input.date!,
            mileageKm: input.mileageKm!,
            volumeMl: input.volumeMl!,
            totalCents: input.totalCents!,
            id: newId(),
            vehicleId,
          })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'fuel',
          entityId: row.id,
          action: 'create',
          label: fuelLabel(row),
          diff: diffFields(null, row, FUEL_LOGGED_FIELDS),
        });
        raiseMileage(tx, row);
        return row;
      });
      return reply.code(201).send(entry);
    },
  );

  app.patch<{ Params: { id: string }; Body: FuelInput }>(
    '/api/fuel/:id',
    { schema: { body: { type: 'object', minProperties: 1, additionalProperties: false, properties: fuelProperties } } },
    async (request, reply) => {
      const input = clean(request.body);
      const row = orm.transaction((tx) => {
        const before = tx.select().from(fuelEntries).where(eq(fuelEntries.id, request.params.id)).get();
        if (!before) return undefined;
        const after = tx.update(fuelEntries).set({ ...input, updatedAt: now }).where(eq(fuelEntries.id, before.id)).returning().get();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'fuel',
          entityId: after.id,
          action: 'update',
          label: fuelLabel(after),
          diff: diffFields(before, after, FUEL_LOGGED_FIELDS),
        });
        raiseMileage(tx, after);
        return after;
      });
      if (!row) return notFound(reply, 'fuel entry');
      return row;
    },
  );

  app.delete<{ Params: { id: string } }>('/api/fuel/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(fuelEntries).where(eq(fuelEntries.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'fuel',
          entityId: row.id,
          action: 'delete',
          label: fuelLabel(row),
          diff: diffFields(row, null, FUEL_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'fuel entry');
    return reply.code(204).send();
  });
}
