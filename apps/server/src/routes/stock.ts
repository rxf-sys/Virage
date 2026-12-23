import { idParams, stockCreate, type StockItem, stockMove, stockUpdate } from '@virage/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { stockItems, vehicles } from '../db/schema.js';
import { badRequest, conflict, notFound } from '../errors.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export async function stockRoutes(app: App, { orm }: { orm: Orm }) {
  function checkVehicle(id: string | null | undefined) {
    if (id && !orm.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, id)).get()) throw badRequest('vehicleId is not a vehicle');
  }

  app.get('/api/stock', async (): Promise<StockItem[]> => orm.select().from(stockItems).orderBy(asc(sql`lower(${stockItems.name})`), asc(stockItems.createdAt)).all());

  app.post('/api/stock', { schema: { body: stockCreate } }, async (request, reply): Promise<StockItem> => {
    const input = request.body;
    checkVehicle(input.vehicleId);
    reply.code(201);
    return orm
      .insert(stockItems)
      .values({ ...input, name: input.name!, unit: input.unit!, amountMilli: input.amountMilli!, id: newId() })
      .returning()
      .get();
  });

  app.patch('/api/stock/:id', { schema: { params: idParams, body: stockUpdate } }, async (request): Promise<StockItem> => {
    checkVehicle(request.body.vehicleId);
    const row = orm
      .update(stockItems)
      .set({ ...request.body, updatedAt: now })
      .where(eq(stockItems.id, request.params.id))
      .returning()
      .get();
    if (!row) throw notFound('stock item');
    return row;
  });

  /** Puts something in or takes it out. The change is relative, so two devices do not overwrite each other. */
  app.post('/api/stock/:id/move', { schema: { params: idParams, body: stockMove } }, async (request): Promise<StockItem> =>
    orm.transaction((tx) => {
      const before = tx.select().from(stockItems).where(eq(stockItems.id, request.params.id)).get();
      if (!before) throw notFound('stock item');
      const amountMilli = before.amountMilli + request.body.changeMilli;
      if (amountMilli < 0) throw conflict('there is less in stock');
      return tx.update(stockItems).set({ amountMilli, updatedAt: now }).where(eq(stockItems.id, before.id)).returning().get();
    }),
  );

  app.delete('/api/stock/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm.delete(stockItems).where(eq(stockItems.id, request.params.id)).returning().get();
    if (!row) throw notFound('stock item');
    return reply.code(204).send();
  });
}
