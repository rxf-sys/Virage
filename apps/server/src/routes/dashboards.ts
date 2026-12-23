import { type CustomPid, customPidInput, type Dashboard, dashboardInput, idParams } from '@virage/shared';
import { asc, eq, sql } from 'drizzle-orm';
import type { Orm } from '../db/client.js';
import { customPids, dashboards } from '../db/schema.js';
import { notFound } from '../errors.js';
import { newId } from '../ids.js';
import type { App } from '../validation.js';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/** Arrangements of gauges for live data, and own values to show in them. The browser talks to the adapter. */
export async function dashboardRoutes(app: App, { orm }: { orm: Orm }) {
  app.get('/api/dashboards', async (): Promise<Dashboard[]> => orm.select().from(dashboards).orderBy(asc(dashboards.createdAt), asc(dashboards.id)).all());

  app.post('/api/dashboards', { schema: { body: dashboardInput } }, async (request, reply): Promise<Dashboard> => {
    reply.code(201);
    return orm
      .insert(dashboards)
      .values({ id: newId(), ...request.body })
      .returning()
      .get();
  });

  app.put('/api/dashboards/:id', { schema: { params: idParams, body: dashboardInput } }, async (request): Promise<Dashboard> => {
    const row = orm
      .update(dashboards)
      .set({ ...request.body, updatedAt: now })
      .where(eq(dashboards.id, request.params.id))
      .returning()
      .get();
    if (!row) throw notFound('dashboard');
    return row;
  });

  app.delete('/api/dashboards/:id', { schema: { params: idParams } }, async (request, reply) => {
    const row = orm.delete(dashboards).where(eq(dashboards.id, request.params.id)).returning().get();
    if (!row) throw notFound('dashboard');
    return reply.code(204).send();
  });

  app.get('/api/custom-pids', async (): Promise<CustomPid[]> => orm.select().from(customPids).orderBy(asc(customPids.createdAt), asc(customPids.id)).all());

  app.post('/api/custom-pids', { schema: { body: customPidInput } }, async (request, reply): Promise<CustomPid> => {
    reply.code(201);
    return orm
      .insert(customPids)
      .values({ id: newId(), ...request.body })
      .returning()
      .get();
  });

  app.put('/api/custom-pids/:id', { schema: { params: idParams, body: customPidInput } }, async (request): Promise<CustomPid> => {
    const row = orm
      .update(customPids)
      .set({ ...request.body, updatedAt: now })
      .where(eq(customPids.id, request.params.id))
      .returning()
      .get();
    if (!row) throw notFound('custom pid');
    return row;
  });

  /** Also takes it off the dashboards; one that is left without gauges goes as well. */
  app.delete('/api/custom-pids/:id', { schema: { params: idParams } }, async (request, reply) => {
    const { id } = request.params;
    orm.transaction((tx) => {
      if (!tx.delete(customPids).where(eq(customPids.id, id)).returning().get()) throw notFound('custom pid');
      for (const dashboard of tx.select().from(dashboards).all()) {
        const gauges = dashboard.gauges.filter((gauge) => gauge.pid !== id);
        if (gauges.length === dashboard.gauges.length) continue;
        const own = eq(dashboards.id, dashboard.id);
        if (gauges.length === 0) tx.delete(dashboards).where(own).run();
        else tx.update(dashboards).set({ gauges, updatedAt: now }).where(own).run();
      }
    });
    return reply.code(204).send();
  });
}
