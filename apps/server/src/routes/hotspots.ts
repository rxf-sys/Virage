import { and, asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { type HotspotRow, hotspots, type PartRow, parts, vehicles } from '../db/schema.js';
import { newId } from '../ids.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });
const badRequest = (reply: FastifyReply, message: string) => reply.code(400).send({ error: 'Bad Request', message });

/** Model coordinates are metres; anything beyond this is a client bug. */
const COORDINATE = { type: 'number', minimum: -50, maximum: 50 } as const;

interface HotspotBody {
  label?: string;
  note?: string | null;
  partId?: string | null;
  x?: number;
  y?: number;
  z?: number;
}

const bodyProperties = {
  label: { type: 'string', minLength: 1, maxLength: 80 },
  note: { anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'null' }] },
  partId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
  x: COORDINATE,
  y: COORDINATE,
  z: COORDINATE,
};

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

export async function hotspotRoutes(app: FastifyInstance, { orm }: HotspotRouteOptions) {
  const partColumns = { id: parts.id, name: parts.name, status: parts.status, projectId: parts.projectId };

  const loadPart = (partId: string | null) =>
    partId ? (orm.select(partColumns).from(parts).where(eq(parts.id, partId)).get() ?? null) : null;

  const partBelongs = (vehicleId: string, partId: string | null | undefined) =>
    !partId || orm.select({ id: parts.id }).from(parts).where(and(eq(parts.id, partId), eq(parts.vehicleId, vehicleId))).get() !== undefined;

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/hotspots', async (request, reply) => {
    const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    const rows = orm
      .select({ hotspot: hotspots, part: partColumns })
      .from(hotspots)
      .leftJoin(parts, eq(parts.id, hotspots.partId))
      .where(eq(hotspots.vehicleId, vehicle.id))
      .orderBy(asc(hotspots.createdAt), asc(sql`hotspots.rowid`))
      .all();
    return rows.map(({ hotspot, part }) => toHotspotDto(hotspot, part?.id ? part : null));
  });

  app.post<{ Params: { id: string }; Body: Required<Pick<HotspotBody, 'label' | 'x' | 'y' | 'z'>> & HotspotBody }>(
    '/api/vehicles/:id/hotspots',
    {
      schema: {
        body: { type: 'object', additionalProperties: false, required: ['label', 'x', 'y', 'z'], properties: bodyProperties },
      },
    },
    async (request, reply) => {
      const vehicle = orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, request.params.id)).get();
      if (!vehicle) return notFound(reply, 'vehicle');
      const { label, note, partId, x, y, z } = request.body;
      if (!label.trim()) return badRequest(reply, 'label must not be blank');
      if (!partBelongs(vehicle.id, partId)) return badRequest(reply, 'partId is not a part of this vehicle');
      const row = orm
        .insert(hotspots)
        .values({ id: newId(), vehicleId: vehicle.id, label: label.trim(), note: note?.trim() || null, partId: partId ?? null, x, y, z })
        .returning()
        .get();
      return reply.code(201).send(toHotspotDto(row, loadPart(row.partId)));
    },
  );

  app.patch<{ Params: { id: string }; Body: HotspotBody }>(
    '/api/hotspots/:id',
    { schema: { body: { type: 'object', minProperties: 1, additionalProperties: false, properties: bodyProperties } } },
    async (request, reply) => {
      const before = orm.select().from(hotspots).where(eq(hotspots.id, request.params.id)).get();
      if (!before) return notFound(reply, 'hotspot');
      const { label, note, partId, x, y, z } = request.body;
      if (label !== undefined && !label.trim()) return badRequest(reply, 'label must not be blank');
      if (!partBelongs(before.vehicleId, partId)) return badRequest(reply, 'partId is not a part of this vehicle');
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
    },
  );

  app.delete<{ Params: { id: string } }>('/api/hotspots/:id', async (request, reply) => {
    const row = orm.delete(hotspots).where(eq(hotspots.id, request.params.id)).returning({ id: hotspots.id }).get();
    if (!row) return notFound(reply, 'hotspot');
    return reply.code(204).send();
  });
}
