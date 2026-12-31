import fs from 'node:fs/promises';
import path from 'node:path';
import { coverUpdate, idParams, mileageReading, type Vehicle, vehicleCreate, type VehicleTag, vehicleUpdate } from '@virage/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db, Orm } from '../db/client.js';
import { files, vehicles, type VehicleRow } from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';
import { diffFields, recordChange, SPEC_FIELDS } from '../history.js';
import { newId } from '../ids.js';
import type { Thumbnails } from '../thumbnails.js';
import type { App } from '../validation.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const LOGGED_FIELDS = [...SPEC_FIELDS, 'bodyType', 'lengthMm', 'fuelType', 'displacementCcm', 'co2GPerKm', 'notes'];

export const vehicleLabel = (v: Pick<VehicleRow, 'make' | 'model' | 'variant'>) => [v.make, v.model, v.variant].filter(Boolean).join(' ');

export const vehicleTag = (v: VehicleRow): VehicleTag => ({ vehicleLabel: vehicleLabel(v), vehiclePlate: v.licensePlate });

/** The vehicle, or a 404 answer. */
export function requireVehicle(db: Db, id: string): VehicleRow {
  const row = db.select().from(vehicles).where(eq(vehicles.id, id)).get();
  if (!row) throw notFound('vehicle');
  return row;
}

/** Raises a vehicle's mileage to an odometer reading. Lower readings are older ones that were entered late. */
export function raiseMileage(tx: Db, vehicleId: string, mileageKm: number | null) {
  const vehicle = tx.select().from(vehicles).where(eq(vehicles.id, vehicleId)).get();
  if (!vehicle || mileageKm === null || (vehicle.mileageKm !== null && mileageKm <= vehicle.mileageKm)) return;
  tx.update(vehicles).set({ mileageKm, updatedAt: now }).where(eq(vehicles.id, vehicle.id)).run();
  recordChange(tx, {
    vehicleId: vehicle.id,
    entity: 'vehicle',
    entityId: vehicle.id,
    action: 'update',
    label: vehicleLabel(vehicle),
    diff: { mileageKm: [vehicle.mileageKm, mileageKm] },
  });
}

interface VehicleRouteOptions {
  orm: Orm;
  uploadsDir: string;
  thumbnails: Thumbnails;
}

export async function vehicleRoutes(app: App, { orm, uploadsDir, thumbnails }: VehicleRouteOptions) {
  app.get('/api/vehicles', async (): Promise<Vehicle[]> => {
    return orm.select().from(vehicles).orderBy(asc(vehicles.createdAt)).all();
  });

  app.post('/api/vehicles', { schema: { body: vehicleCreate } }, async (request, reply): Promise<Vehicle> => {
    const input = request.body;
    const row = orm.transaction((tx) => {
      const created = tx
        .insert(vehicles)
        .values({ ...input, id: newId() })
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
    reply.code(201);
    return row;
  });

  app.get('/api/vehicles/:id', { schema: { params: idParams } }, async (request): Promise<Vehicle> => {
    return requireVehicle(orm, request.params.id);
  });

  app.patch('/api/vehicles/:id', { schema: { params: idParams, body: vehicleUpdate } }, async (request): Promise<Vehicle> => {
    const input = request.body;
    const row = orm.transaction((tx) => {
      const before = requireVehicle(tx, request.params.id);
      const after = tx
        .update(vehicles)
        .set({ ...input, updatedAt: now })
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
    return row;
  });

  app.post('/api/vehicles/:id/mileage', { schema: { params: idParams, body: mileageReading } }, async (request): Promise<Vehicle> => {
    const { id } = requireVehicle(orm, request.params.id);
    orm.transaction((tx) => raiseMileage(tx, id, request.body.mileageKm));
    return requireVehicle(orm, id);
  });

  app.put('/api/vehicles/:id/cover', { schema: { params: idParams, body: coverUpdate } }, async (request): Promise<Vehicle> => {
    const { id } = request.params;
    requireVehicle(orm, id);
    const { fileId } = request.body;
    if (fileId !== null) {
      const photo = orm
        .select()
        .from(files)
        .where(and(eq(files.id, fileId), eq(files.vehicleId, id), eq(files.kind, 'photo')))
        .get();
      if (!photo) throw badRequest('fileId is not a photo of this vehicle');
    }
    const row = orm.update(vehicles).set({ coverFileId: fileId }).where(eq(vehicles.id, id)).returning().get();
    return row!;
  });

  app.delete('/api/vehicles/:id', { schema: { params: idParams } }, async (request, reply) => {
    const { id } = request.params;
    const deleted = orm.delete(vehicles).where(eq(vehicles.id, id)).returning({ id: vehicles.id }).get();
    if (!deleted) throw notFound('vehicle');
    // Rows are gone via ON DELETE CASCADE; remove the stored files as well.
    await fs.rm(path.join(uploadsDir, id), { recursive: true, force: true });
    await thumbnails.removeVehicle(id);
    return reply.code(204).send();
  });
}
