import { idParams, type Timeline, todayIso } from '@virage/shared';
import type { Orm } from '../db/client.js';
import { readTimeline } from '../timeline.js';
import type { App } from '../validation.js';
import { requireVehicle } from './vehicles.js';

export async function timelineRoutes(app: App, { orm }: { orm: Orm }) {
  app.get('/api/vehicles/:id/timeline', { schema: { params: idParams } }, async (request): Promise<Timeline> => {
    return readTimeline(orm, requireVehicle(orm, request.params.id), todayIso());
  });
}
