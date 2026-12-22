import { idParams, type Part, wishCreate, wishFields, type WishItem, type Wishlist, wishMove, wishUpdate } from '@virage/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { parts, projects, type WishItemRow, wishItems } from '../db/schema.js';
import { badRequest, notFound } from '../errors.js';
import { diffFields, recordChange } from '../history.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';
import { PART_LOGGED_FIELDS } from './projects.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

const WISH_LOGGED_FIELDS = Object.keys(wishFields.shape);

const PRIORITY_ORDER: Record<WishItemRow['priority'], number> = { high: 0, medium: 1, low: 2 };

export async function wishlistRoutes(app: App, { orm }: { orm: Orm }) {
  /** Items by priority, then oldest first; with totals against the vehicle's budget. */
  app.get('/api/vehicles/:id/wishlist', { schema: { params: idParams } }, async (request): Promise<Wishlist> => {
    const vehicle = requireVehicle(orm, request.params.id);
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

  app.post('/api/vehicles/:id/wishlist', { schema: { params: idParams, body: wishCreate } }, async (request, reply): Promise<WishItem> => {
    const input = request.body;
    const vehicleId = request.params.id;
    requireVehicle(orm, vehicleId);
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
    reply.code(201);
    return row;
  });

  app.patch('/api/wishlist/:id', { schema: { params: idParams, body: wishUpdate } }, async (request): Promise<WishItem> => {
    const input = request.body;
    const row = orm.transaction((tx) => {
      const before = tx.select().from(wishItems).where(eq(wishItems.id, request.params.id)).get();
      if (!before) return undefined;
      const after = tx
        .update(wishItems)
        .set({ ...input, updatedAt: now })
        .where(eq(wishItems.id, before.id))
        .returning()
        .get();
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
    if (!row) throw notFound('wish item');
    return row;
  });

  app.delete('/api/wishlist/:id', { schema: { params: idParams } }, async (request, reply) => {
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
    if (!deleted) throw notFound('wish item');
    return reply.code(204).send();
  });

  /** Turns a wish into a planned part of a project of the same vehicle. */
  app.post('/api/wishlist/:id/move', { schema: { params: idParams, body: wishMove } }, async (request, reply): Promise<Part> => {
    const wish = orm.select().from(wishItems).where(eq(wishItems.id, request.params.id)).get();
    if (!wish) throw notFound('wish item');
    const project = orm.select().from(projects).where(eq(projects.id, request.body.projectId)).get();
    if (!project || project.vehicleId !== wish.vehicleId) throw badRequest('projectId is not a project of this vehicle');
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
    reply.code(201);
    return part;
  });
}
