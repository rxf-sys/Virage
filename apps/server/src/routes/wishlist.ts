import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Orm } from '../db/client.js';
import { PART_CATEGORIES, parts, projects, vehicles, WISH_PRIORITIES, type WishItemRow, wishItems } from '../db/schema.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import { PART_LOGGED_FIELDS } from './projects.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const nullableString = (maxLength: number) => ({ anyOf: [{ type: 'string', maxLength }, { type: 'null' }] });

const wishProperties = {
  name: { type: 'string', minLength: 1, maxLength: 120 },
  brand: nullableString(80),
  category: { type: 'string', enum: PART_CATEGORIES },
  url: { anyOf: [{ type: 'string', maxLength: 2000, pattern: '^https?://' }, { type: 'null' }, { type: 'string', maxLength: 0 }] },
  priceCents: { anyOf: [{ type: 'integer', minimum: 0, maximum: 100_000_000 }, { type: 'null' }] },
  quantity: { type: 'integer', minimum: 1, maximum: 999 },
  priority: { type: 'string', enum: WISH_PRIORITIES },
  notes: nullableString(5000),
} as const;

const WISH_LOGGED_FIELDS = Object.keys(wishProperties);

type WishInput = Partial<Omit<WishItemRow, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;

/** Trims strings and turns blank optional strings into null. */
function clean<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    out[key] = typeof value === 'string' ? value.trim() || null : value;
  }
  return out as T;
}

const PRIORITY_ORDER: Record<WishItemRow['priority'], number> = { high: 0, medium: 1, low: 2 };

const notFound = (reply: FastifyReply, what: string) => reply.code(404).send({ error: 'Not Found', message: `${what} not found` });
const badRequest = (reply: FastifyReply, message: string) => reply.code(400).send({ error: 'Bad Request', message });

export async function wishlistRoutes(app: FastifyInstance, { orm }: { orm: Orm }) {
  /** Items by priority, then oldest first; with totals against the vehicle's budget. */
  app.get<{ Params: { id: string } }>('/api/vehicles/:id/wishlist', async (request, reply) => {
    const vehicle = orm.select().from(vehicles).where(eq(vehicles.id, request.params.id)).get();
    if (!vehicle) return notFound(reply, 'vehicle');
    const items = orm
      .select()
      .from(wishItems)
      .where(eq(wishItems.vehicleId, vehicle.id))
      .orderBy(asc(wishItems.createdAt))
      .all()
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    const totalCents = items.reduce((sum, i) => sum + (i.priceCents ?? 0) * i.quantity, 0);
    return {
      items,
      budgetCents: vehicle.wishlistBudgetCents,
      totalCents,
      unpricedCount: items.filter((i) => i.priceCents === null).length,
    };
  });

  app.post<{ Params: { id: string }; Body: WishInput }>(
    '/api/vehicles/:id/wishlist',
    { schema: { body: { type: 'object', required: ['name'], additionalProperties: false, properties: wishProperties } } },
    async (request, reply) => {
      const input = clean(request.body);
      if (!input.name) return badRequest(reply, 'name must not be blank');
      const vehicleId = request.params.id;
      if (!orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, vehicleId)).get()) return notFound(reply, 'vehicle');
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(wishItems)
          .values({ ...input, name: input.name!, id: newId(), vehicleId })
          .returning()
          .get();
        recordChange(tx, {
          vehicleId,
          entity: 'wish',
          entityId: created.id,
          action: 'create',
          label: created.name,
          diff: diffFields(null, created, WISH_LOGGED_FIELDS),
        });
        return created;
      });
      return reply.code(201).send(row);
    },
  );

  app.patch<{ Params: { id: string }; Body: WishInput }>(
    '/api/wishlist/:id',
    { schema: { body: { type: 'object', minProperties: 1, additionalProperties: false, properties: wishProperties } } },
    async (request, reply) => {
      const input = clean(request.body);
      if (input.name === null) return badRequest(reply, 'name must not be blank');
      const row = orm.transaction((tx) => {
        const before = tx.select().from(wishItems).where(eq(wishItems.id, request.params.id)).get();
        if (!before) return undefined;
        const after = tx.update(wishItems).set({ ...input, updatedAt: now }).where(eq(wishItems.id, before.id)).returning().get();
        recordChange(tx, {
          vehicleId: after.vehicleId,
          entity: 'wish',
          entityId: after.id,
          action: 'update',
          label: after.name,
          diff: diffFields(before, after, WISH_LOGGED_FIELDS),
        });
        return after;
      });
      if (!row) return notFound(reply, 'wish item');
      return row;
    },
  );

  app.delete<{ Params: { id: string } }>('/api/wishlist/:id', async (request, reply) => {
    const deleted = orm.transaction((tx) => {
      const row = tx.delete(wishItems).where(eq(wishItems.id, request.params.id)).returning().get();
      if (row) {
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'wish',
          entityId: row.id,
          action: 'delete',
          label: row.name,
          diff: diffFields(row, null, WISH_LOGGED_FIELDS),
        });
      }
      return row;
    });
    if (!deleted) return notFound(reply, 'wish item');
    return reply.code(204).send();
  });

  /** Turns a wish into a planned part of a project of the same vehicle. */
  app.post<{ Params: { id: string }; Body: { projectId: string } }>(
    '/api/wishlist/:id/move',
    {
      schema: {
        body: { type: 'object', required: ['projectId'], additionalProperties: false, properties: { projectId: { type: 'string', minLength: 1 } } },
      },
    },
    async (request, reply) => {
      const wish = orm.select().from(wishItems).where(eq(wishItems.id, request.params.id)).get();
      if (!wish) return notFound(reply, 'wish item');
      const project = orm.select().from(projects).where(eq(projects.id, request.body.projectId)).get();
      if (!project || project.vehicleId !== wish.vehicleId) return badRequest(reply, 'projectId is not a project of this vehicle');
      const part = orm.transaction((tx) => {
        const notes = [wish.notes, wish.url].filter(Boolean).join('\n') || null;
        const row = tx
          .insert(parts)
          .values({
            id: newId(),
            projectId: project.id,
            vehicleId: wish.vehicleId,
            name: wish.name,
            brand: wish.brand,
            category: wish.category,
            status: 'planned',
            priceCents: wish.priceCents,
            quantity: wish.quantity,
            notes,
          })
          .returning()
          .get();
        tx.update(projects).set({ updatedAt: now }).where(eq(projects.id, project.id)).run();
        tx.delete(wishItems).where(eq(wishItems.id, wish.id)).run();
        recordChange(tx, {
          vehicleId: row.vehicleId,
          entity: 'part',
          entityId: row.id,
          action: 'create',
          label: row.name,
          diff: diffFields(null, row, PART_LOGGED_FIELDS),
        });
        return row;
      });
      return reply.code(201).send(part);
    },
  );
}
