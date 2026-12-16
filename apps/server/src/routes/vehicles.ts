import fs from 'node:fs/promises';
import path from 'node:path';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Orm } from '../db/client.js';
import { files, vehicles, type VehicleRow } from '../db/schema.js';
import { diffFields, recordChange, SPEC_FIELDS } from '../history.js';
import { newId } from '../ids.js';

const LOGGED_FIELDS = [...SPEC_FIELDS, 'notes'];

export const vehicleLabel = (v: Pick<VehicleRow, 'make' | 'model' | 'variant'>) =>
  [v.make, v.model, v.variant].filter(Boolean).join(' ');

const nullableString = (maxLength: number, pattern?: string) => ({
  anyOf: [{ type: 'string', minLength: 1, maxLength, ...(pattern ? { pattern } : {}) }, { type: 'null' }],
});
const nullableInt = (minimum: number, maximum: number) => ({
  anyOf: [{ type: 'integer', minimum, maximum }, { type: 'null' }],
});

const vehicleProperties = {
  make: { type: 'string', minLength: 1, maxLength: 60 },
  model: { type: 'string', minLength: 1, maxLength: 80 },
  variant: nullableString(80),
  // ISO 3779: 17 characters, no I, O or Q.
  vin: nullableString(17, '^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$'),
  hsn: nullableString(4, '^[0-9]{4}$'),
  tsn: nullableString(10, '^[A-Za-z0-9]{3,10}$'),
  firstRegistration: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
  engineCode: nullableString(10),
  gearbox: nullableString(60),
  colorName: nullableString(40),
  colorCode: nullableString(10),
  powerKw: nullableInt(1, 2000),
  weightKg: nullableInt(100, 10000),
  licensePlate: nullableString(15),
  mileageKm: nullableInt(0, 3_000_000),
  notes: nullableString(5000),
  wishlistBudgetCents: nullableInt(0, 100_000_000),
  purchasePriceCents: nullableInt(0, 100_000_000),
  purchaseDate: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
} as const;

export type VehicleInput = {
  make: string;
  model: string;
} & Partial<Record<Exclude<keyof typeof vehicleProperties, 'make' | 'model'>, string | number | null>>;

const UPPERCASE_FIELDS = ['vin', 'tsn', 'engineCode', 'colorCode', 'licensePlate'] as const;

/** Trims strings, turns empty strings into null and upper-cases identifiers. */
export function normalizeVehicleInput<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      const upper = (UPPERCASE_FIELDS as readonly string[]).includes(key);
      out[key] = trimmed === '' ? null : upper ? trimmed.toUpperCase() : trimmed;
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

export function toVehicleDto(row: VehicleRow) {
  return { ...row };
}

interface VehicleRouteOptions {
  orm: Orm;
  uploadsDir: string;
}

export async function vehicleRoutes(app: FastifyInstance, { orm, uploadsDir }: VehicleRouteOptions) {
  const findVehicle = (id: string) => orm.select().from(vehicles).where(eq(vehicles.id, id)).get();

  app.get('/api/vehicles', async () => {
    const rows = orm.select().from(vehicles).orderBy(asc(vehicles.createdAt)).all();
    return rows.map(toVehicleDto);
  });

  app.post<{ Body: VehicleInput }>(
    '/api/vehicles',
    {
      schema: {
        body: { type: 'object', required: ['make', 'model'], additionalProperties: false, properties: vehicleProperties },
      },
    },
    async (request, reply) => {
      const input = normalizeVehicleInput(request.body);
      if (!input.make || !input.model) {
        return reply.code(400).send({ error: 'Bad Request', message: 'make and model must not be blank' });
      }
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(vehicles)
          .values({ ...(input as typeof vehicles.$inferInsert), id: newId() })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: created.id,
          entity: 'vehicle',
          entityId: created.id,
          action: 'create',
          label: vehicleLabel(created),
          diff: diffFields(null, created, LOGGED_FIELDS),
        });
        return created;
      });
      return reply.code(201).send(toVehicleDto(row));
    },
  );

  app.get<{ Params: { id: string } }>('/api/vehicles/:id', async (request, reply) => {
    const row = findVehicle(request.params.id);
    if (!row) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });
    return toVehicleDto(row);
  });

  app.patch<{ Params: { id: string }; Body: Partial<VehicleInput> }>(
    '/api/vehicles/:id',
    {
      schema: {
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: vehicleProperties },
      },
    },
    async (request, reply) => {
      const input = normalizeVehicleInput(request.body);
      if (input.make === null || input.model === null) {
        return reply.code(400).send({ error: 'Bad Request', message: 'make and model must not be blank' });
      }
      const row = orm.transaction((tx) => {
        const before = tx.select().from(vehicles).where(eq(vehicles.id, request.params.id)).get();
        if (!before) return undefined;
        const after = tx
          .update(vehicles)
          .set({ ...(input as Partial<typeof vehicles.$inferInsert>), updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
          .where(eq(vehicles.id, before.id))
          .returning()
          .get();
        recordChange(tx, {
          vehicleId: after.id,
          entity: 'vehicle',
          entityId: after.id,
          action: 'update',
          label: vehicleLabel(after),
          diff: diffFields(before, after, LOGGED_FIELDS),
        });
        return after;
      });
      if (!row) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });
      return toVehicleDto(row);
    },
  );

  app.put<{ Params: { id: string }; Body: { fileId: string | null } }>(
    '/api/vehicles/:id/cover',
    {
      schema: {
        body: {
          type: 'object',
          required: ['fileId'],
          additionalProperties: false,
          properties: { fileId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] } },
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      if (!findVehicle(id)) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });
      const { fileId } = request.body;
      if (fileId !== null) {
        const photo = orm
          .select()
          .from(files)
          .where(and(eq(files.id, fileId), eq(files.vehicleId, id), eq(files.kind, 'photo')))
          .get();
        if (!photo) return reply.code(400).send({ error: 'Bad Request', message: 'fileId is not a photo of this vehicle' });
      }
      const row = orm.update(vehicles).set({ coverFileId: fileId }).where(eq(vehicles.id, id)).returning().get();
      return toVehicleDto(row!);
    },
  );

  app.delete<{ Params: { id: string } }>('/api/vehicles/:id', async (request, reply) => {
    const { id } = request.params;
    const deleted = orm.delete(vehicles).where(eq(vehicles.id, id)).returning({ id: vehicles.id }).get();
    if (!deleted) return reply.code(404).send({ error: 'Not Found', message: 'vehicle not found' });
    // Rows are gone via ON DELETE CASCADE; remove the stored files as well.
    await fs.rm(path.join(uploadsDir, id), { recursive: true, force: true });
    return reply.code(204).send();
  });
}
