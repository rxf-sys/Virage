import { type Hotspot, hotspotCreate, hotspotUpdate, idParams } from '@virage/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { type HotspotRow, hotspots, type PartRow, parts } from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export function toHotspotDto(row: HotspotRow, part: Pick<PartRow, 'id' | 'name' | 'status' | 'projectId'> | null) {
  return {
    id: row.id,
    vehicleId: row.vehicleId,
    label: row.label,
    note: row.note,
    position: [row.x, row.y, row.z] as [number, number, number],
    part: part ? { id: part.id, name: part.name, status: part.status, projectId: part.projectId } : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

interface HotspotRouteOptions {
  orm: Orm;
}

export async function hotspotRoutes(app: App, { orm }: HotspotRouteOptions) {
  const partColumns = { id: parts.id, name: parts.name, status: parts.status, projectId: parts.projectId };

  const loadPart = (partId: string | null) =>
    partId ? (orm.select(partColumns).from(parts).where(eq(parts.id, partId)).get() ?? null) : null;

  const partBelongs = (vehicleId: string, partId: string | null | undefined) =>
    !partId ||
    orm
      .select({ id: parts.id })
      .from(parts)
      .where(and(eq(parts.id, partId), eq(parts.vehicleId, vehicleId)))
      .get() !== undefined;

  app.get('/api/vehicles/:id/hotspots', { schema: { params: idParams } }, async (request): Promise<Hotspot[]> => {
    const vehicle = requireVehicle(orm, request.params.id);
    const rows = orm
      .select({ hotspot: hotspots, part: partColumns })
      .from(hotspots)
      .leftJoin(parts, eq(parts.id, hotspots.partId))
      .where(eq(hotspots.vehicleId, vehicle.id))
      .orderBy(asc(hotspots.createdAt), asc(sql`hotspots.rowid`))
      .all();
    return rows.map(({ hotspot, part }) => toHotspotDto(hotspot, part?.id ? part : null));
  });

  app.post(
    '/api/vehicles/:id/hotspots',
    { schema: { params: idParams, body: hotspotCreate } },
    async (request, reply): Promise<Hotspot> => {
      const vehicle = requireVehicle(orm, request.params.id);
      const { label, note, partId, x, y, z } = request.body;
      if (!partBelongs(vehicle.id, partId)) throw badRequest('partId is not a part of this vehicle');
      const row = orm
        .insert(hotspots)
        .values({ id: newId(), vehicleId: vehicle.id, label: label.trim(), note: note?.trim() || null, partId: partId ?? null, x, y, z })
        .returning()
        .get();
      reply.code(201);
      return toHotspotDto(row, loadPart(row.partId));
    },
  );

  app.patch('/api/hotspots/:id', { schema: { params: idParams, body: hotspotUpdate } }, async (request): Promise<Hotspot> => {
    const before = orm.select().from(hotspots).where(eq(hotspots.id, request.params.id)).get();
    if (!before) throw notFound('hotspot');
    const { label, note, partId, x, y, z } = request.body;
    if (!partBelongs(before.vehicleId, partId)) throw badRequest('partId is not a part of this vehicle');
    const row = orm
      .update(hotspots)
      .set({
        ...(label !== undefined ? { label: label.trim() } : {}),
        ...(note !== undefined ? { note: note?.trim() || null } : {}),
        ...(partId !== undefined ? { partId } : {}),
        ...(x !== undefined ? { x } : {}),
        ...(y !== undefined ? { y } : {}),
        ...(z !== undefined ? { z } : {}),
        updatedAt: now,
      })
      .where(eq(hotspots.id, before.id))
      .returning()
      .get();
    return toHotspotDto(row, loadPart(row.partId));
  });

  app.delete('/api/hotspots/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm.delete(hotspots).where(eq(hotspots.id, request.params.id)).returning({ id: hotspots.id }).get();
    if (!row) throw notFound('hotspot');
    return reply.code(204).send();
  });
}
