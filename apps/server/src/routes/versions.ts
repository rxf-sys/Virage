import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Orm } from '../db/client.js';
import { vehicles, versions, type VersionRow } from '../db/schema.js';
import { createVersion, currentSnapshot, diffSnapshots, listChanges } from '../history.js';

const toVersionSummary = ({ snapshot, ...rest }: VersionRow) => ({
  ...rest,
  partCount: snapshot.parts.length,
  partsValueCents: snapshot.parts.reduce((sum, p) => sum + (p.priceCents ?? 0) * p.quantity, 0),
});

export const CURRENT = 'current';

export async function versionRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  const vehicleExists = (id: string) => orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, id)).get() !== undefined;
  const notFound = (what: string) => ({ error: 'Not Found', message: `${what} not found` });

  app.get<{ Params: { id: string } }>('/api/vehicles/:id/versions', async (request, reply) => {
    if (!vehicleExists(request.params.id)) return reply.code(404).send(notFound('vehicle'));
    const rows = orm
      .select()
      .from(versions)
      .where(eq(versions.vehicleId, request.params.id))
      .orderBy(desc(versions.number))
      .all();
    return rows.map(toVersionSummary);
  });

  app.post<{ Params: { id: string }; Body: { label: string; note?: string | null } }>(
    '/api/vehicles/:id/versions',
    {
      schema: {
        body: {
          type: 'object',
          required: ['label'],
          additionalProperties: false,
          properties: {
            label: { type: 'string', minLength: 1, maxLength: 120 },
            note: { anyOf: [{ type: 'string', maxLength: 5000 }, { type: 'null' }] },
          },
        },
      },
    },
    async (request, reply) => {
      const label = request.body.label.trim();
      if (!label) return reply.code(400).send({ error: 'Bad Request', message: 'label must not be blank' });
      if (!vehicleExists(request.params.id)) return reply.code(404).send(notFound('vehicle'));
      const row = createVersion(orm, request.params.id, { label, note: request.body.note?.trim() || null });
      return reply.code(201).send(row);
    },
  );

  app.get<{ Params: { id: string } }>('/api/versions/:id', async (request, reply) => {
    const row = orm.select().from(versions).where(eq(versions.id, request.params.id)).get();
    if (!row) return reply.code(404).send(notFound('version'));
    return row;
  });

  app.get<{ Params: { id: string }; Querystring: { from: string; to?: string } }>(
    '/api/vehicles/:id/compare',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['from'],
          properties: { from: { type: 'string', minLength: 1 }, to: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request, reply) => {
      const vehicleId = request.params.id;
      if (!vehicleExists(vehicleId)) return reply.code(404).send(notFound('vehicle'));
      const resolve = (ref: string) => {
        if (ref === CURRENT) {
          const snapshot = currentSnapshot(orm, vehicleId)!;
          return { ref: { id: CURRENT, number: null, label: 'Aktueller Stand', createdAt: null }, snapshot };
        }
        const row = orm
          .select()
          .from(versions)
          .where(and(eq(versions.id, ref), eq(versions.vehicleId, vehicleId)))
          .get();
        if (!row) return undefined;
        return { ref: { id: row.id, number: row.number, label: row.label, createdAt: row.createdAt }, snapshot: row.snapshot };
      };
      const from = resolve(request.query.from);
      const to = resolve(request.query.to ?? CURRENT);
      if (!from || !to) return reply.code(404).send(notFound('version'));
      return { from: from.ref, to: to.ref, diff: diffSnapshots(from.snapshot, to.snapshot) };
    },
  );

  app.get<{ Params: { id: string }; Querystring: { limit?: number } }>(
    '/api/vehicles/:id/changes',
    {
      schema: {
        querystring: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 } } },
      },
    },
    async (request, reply) => {
      if (!vehicleExists(request.params.id)) return reply.code(404).send(notFound('vehicle'));
      return listChanges(orm, request.params.id, request.query.limit ?? 100);
    },
  );
}
