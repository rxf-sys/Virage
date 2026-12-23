import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { calendarParams, type CalendarFeed, idParams, type PushDevice, pushDeviceCreate, type PushStatus } from '@virage/shared';
import { asc, eq } from 'drizzle-orm';
import { buildCalendar } from '../calendar.js';
import type { Orm } from '../db/client.js';
import { type PushDeviceRow, pushDevices } from '../db/schema.js';
import { listDueItems } from '../due.js';
import { badRequest, failedElsewhere, HttpError, notFound } from '../errors.js';
import { newId } from '../ids.js';
import { todayIso } from '../maintenance.js';
import { isPushService, pushKeys, type PushSender, pushTo } from '../push.js';
import { readSetting, removeSetting, writeSetting } from '../settings.js';
import type { App } from '../validation.js';

interface NotificationRouteOptions {
  orm: Orm;
  sendPush: PushSender;
  appOrigin: string | undefined;
}

const digest = (text: string) => createHash('sha256').update(text).digest();
const isSame = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

const toDeviceDto = ({ id, name, endpoint, createdAt }: PushDeviceRow): PushDevice => ({ id, name, endpoint, createdAt });

/** Ways to be told about due dates outside of the app: a calendar to subscribe to, and notifications. */
export async function notificationRoutes(app: App, { orm, sendPush, appOrigin }: NotificationRouteOptions) {
  const feedDto = (token: string | undefined): CalendarFeed => ({ path: token ? `/api/calendar/${token}/virage.ics` : null });

  app.get('/api/calendar', async (): Promise<CalendarFeed> => feedDto(readSetting(orm, 'calendarToken')));

  /** Turns the calendar on, or replaces its address so that the old one stops working. */
  app.post('/api/calendar', async (): Promise<CalendarFeed> => {
    const token = randomBytes(32).toString('base64url');
    writeSetting(orm, 'calendarToken', token);
    return feedDto(token);
  });

  app.delete('/api/calendar', async (_request, reply) => {
    removeSetting(orm, 'calendarToken');
    return reply.code(204).send();
  });

  // Calendar apps cannot log in, so the secret is in the address. It is kept out of the log.
  app.get('/api/calendar/:token/virage.ics', { config: { public: true }, logLevel: 'silent', schema: { params: calendarParams } }, async (request, reply) => {
    const token = readSetting(orm, 'calendarToken');
    if (!token || !isSame(request.params.token, token)) throw notFound('calendar');
    return reply.type('text/calendar; charset=utf-8').header('cache-control', 'private, no-cache').send(buildCalendar(listDueItems(orm, todayIso()), appOrigin));
  });

  app.get('/api/push', async (): Promise<PushStatus> => ({
    publicKey: pushKeys(orm).publicKey,
    devices: orm.select().from(pushDevices).orderBy(asc(pushDevices.createdAt)).all().map(toDeviceDto),
  }));

  app.post('/api/push/devices', { schema: { body: pushDeviceCreate } }, async (request, reply) => {
    const { name, endpoint, keys } = request.body;
    if (!isPushService(endpoint)) throw badRequest('endpoint: not a known push service');
    const values = { name, endpoint, p256dh: keys.p256dh, auth: keys.auth };
    const row = orm
      .insert(pushDevices)
      .values({ id: newId(), ...values })
      .onConflictDoUpdate({ target: pushDevices.endpoint, set: values })
      .returning()
      .get();
    return reply.code(201).send(toDeviceDto(row));
  });

  app.post('/api/push/devices/:id/test', { schema: { params: idParams } }, async (request, reply) => {
    const device = orm.select().from(pushDevices).where(eq(pushDevices.id, request.params.id)).get();
    if (!device) throw notFound('device');
    try {
      const result = await pushTo(orm, sendPush, device, { title: 'Virage', body: 'Benachrichtigungen kommen auf diesem Gerät an.', path: '/notifications' });
      if (result === 'gone') throw new HttpError(410, 'the device no longer takes notifications');
    } catch (error) {
      if (error instanceof HttpError) throw error;
      request.log.error({ err: error }, 'test notification failed');
      throw failedElsewhere('the push service could not be reached or refused the message');
    }
    return reply.code(204).send();
  });

  app.delete('/api/push/devices/:id', { schema: { params: idParams } }, async (request, reply) => {
    const removed = orm.delete(pushDevices).where(eq(pushDevices.id, request.params.id)).returning().get();
    if (!removed) throw notFound('device');
    return reply.code(204).send();
  });
}
