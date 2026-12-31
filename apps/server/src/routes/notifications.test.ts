import { type BackupStatus, type CalendarFeed, type PushDevice, type PushMessage, type PushStatus, todayIso } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dueNotices } from '../db/schema.js';
import { sendBackupNotice, sendDueNotices } from '../notices.js';
import { isPushService, type PushSender } from '../push.js';
import { createTestContext, type TestContext } from '../test/context.js';

const ENDPOINT = 'https://web.push.apple.com/abc';
const NOON = new Date(2027, 0, 5, 12);
const log = { info: vi.fn(), error: vi.fn() };
const sendWebhook = vi.fn();

let ctx: TestContext;
let sent: { device: string; message: PushMessage }[];
let failure: unknown;
const sendPush: PushSender = async (device, payload) => {
  if (failure) throw failure;
  sent.push({ device: device.name, message: JSON.parse(payload) as PushMessage });
};

const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, payload });
const addDevice = async (name = 'iPhone', endpoint = ENDPOINT) =>
  (await call('POST', '/api/push/devices', { name, endpoint, keys: { p256dh: 'p', auth: 'a' } })).json<PushDevice>();
/** Days after NOON. */
const isoIn = (days: number) => todayIso(new Date(2027, 0, 5 + days, 12));

async function addReminder(title: string, dueDate: string) {
  const vehicle = (await call('POST', '/api/vehicles', { make: 'Audi', model: 'S3' })).json<{ id: string }>();
  const reminder = (await call('POST', `/api/vehicles/${vehicle.id}/reminders`, { type: 'other', title, dueDate })).json<{ id: string }>();
  return { vehicleId: vehicle.id, id: reminder.id };
}

beforeEach(async () => {
  sent = [];
  failure = undefined;
  log.error.mockClear();
  ctx = await createTestContext({ sendPush });
});
afterEach(() => ctx.close());

describe('calendar feed', () => {
  it('is off at first and stops working at its old address when that is replaced or turned off', async () => {
    await addReminder('HU / AU', '2027-03-04');
    expect((await call('GET', '/api/calendar')).json()).toEqual({ path: null });
    expect((await call('GET', '/api/calendar/undefined/virage.ics')).statusCode).toBe(404);

    const first = (await call('POST', '/api/calendar')).json<CalendarFeed>().path!;
    const feed = await call('GET', first);
    expect(feed.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(feed.body).toContain('SUMMARY:HU / AU · Audi S3');
    expect((await call('GET', '/api/calendar')).json()).toEqual({ path: first });

    const second = (await call('POST', '/api/calendar')).json<CalendarFeed>().path!;
    expect((await call('GET', first)).statusCode).toBe(404);
    expect((await call('GET', second)).statusCode).toBe(200);
    expect((await call('DELETE', '/api/calendar')).statusCode).toBe(204);
    expect((await call('GET', second)).statusCode).toBe(404);
  });

  it('needs no login, unlike its settings', async () => {
    const secured = await createTestContext({ appOrigin: 'https://virage.example' });
    const get = (url: string) => secured.app.inject({ method: 'GET', url, headers: { host: 'virage.example' } });
    expect((await get('/api/calendar/wrong/virage.ics')).statusCode).toBe(404);
    expect((await get('/api/calendar')).statusCode).toBe(401);
    expect((await get('/api/push')).statusCode).toBe(401);
    await secured.close();
  });
});

describe('push devices', () => {
  it('keeps one entry per browser and one key pair', async () => {
    await addDevice('iPhone');
    await addDevice('iPhone von heute');
    const status = (await call('GET', '/api/push')).json<PushStatus>();
    expect(status.devices.map((d) => d.name)).toEqual(['iPhone von heute']);
    expect((await call('GET', '/api/push')).json<PushStatus>().publicKey).toBe(status.publicKey);
    expect((await call('DELETE', `/api/push/devices/${status.devices[0]!.id}`)).statusCode).toBe(204);
    expect((await call('GET', '/api/push')).json<PushStatus>().devices).toEqual([]);
  });

  it('only calls the push services of browsers', () => {
    expect(isPushService('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushService('https://db5p.notify.windows.com/w/?token=x')).toBe(true);
    for (const url of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://fcm.googleapis.com.evil.test/x', 'https://192.168.1.1/', 'x']) {
      expect(isPushService(url), url).toBe(false);
    }
  });

  it('sends a test, and removes a device that ended its subscription', async () => {
    const { id } = await addDevice();
    expect((await call('POST', `/api/push/devices/${id}/test`)).statusCode).toBe(204);
    expect(sent).toHaveLength(1);
    failure = new Error('no route');
    expect((await call('POST', `/api/push/devices/${id}/test`)).statusCode).toBe(424);
    failure = Object.assign(new Error('gone'), { statusCode: 410 });
    expect((await call('POST', `/api/push/devices/${id}/test`)).statusCode).toBe(410);
    expect((await call('GET', '/api/push')).json<PushStatus>().devices).toEqual([]);
  });
});

describe('due notices', () => {
  const check = (now = NOON) => sendDueNotices(ctx.db.orm, { sendPush, sendWebhook }, now, log);

  it('tells every device once per stage', async () => {
    const { id, vehicleId } = await addReminder('HU / AU', isoIn(20));
    await addReminder('Zündkerzen', isoIn(200));
    expect(await check()).toBe(0);
    await addDevice('iPhone');
    await addDevice('Mac', 'https://fcm.googleapis.com/x');

    expect(await check()).toBe(1);
    expect(sent.map((s) => s.device)).toEqual(['iPhone', 'Mac']);
    expect(sent[0]!.message).toEqual({ title: 'HU / AU ist bald fällig', body: 'Audi S3 · in 20 Tagen', path: `/vehicles/${vehicleId}?tab=service` });
    expect(await check()).toBe(0);

    await call('PATCH', `/api/reminders/${id}`, { dueDate: isoIn(-1) });
    expect(await check()).toBe(1);
    expect(sent.at(-1)!.message.title).toBe('HU / AU ist überfällig');

    await call('DELETE', `/api/reminders/${id}`);
    expect(await check()).toBe(0);
    expect(ctx.db.orm.select().from(dueNotices).all()).toEqual([]);
  });

  it('puts several items into one message and stays silent at night', async () => {
    await addDevice();
    for (let i = 0; i < 6; i++) await addReminder(`Termin ${i}`, isoIn(i + 2));
    expect(await check(new Date(2027, 0, 5, 3))).toBe(0);
    expect(await check()).toBe(6);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message).toMatchObject({ title: '6 Termine brauchen Aufmerksamkeit', path: '/' });
    expect(sent[0]!.message.body.split('\n')).toHaveLength(5);
    expect(sent[0]!.message.body).toMatch(/und 2 weitere$/);
  });

  it('tries again when no device could be reached', async () => {
    await addDevice();
    await addReminder('HU / AU', isoIn(20));
    failure = new Error('offline');
    expect(await check()).toBe(0);
    expect(log.error).toHaveBeenCalledOnce();
    failure = undefined;
    expect(await check()).toBe(1);
  });
});

describe('backup notice', () => {
  const at = (day: number, hour = 12) => new Date(2027, 0, day, hour);
  const daily = { newestAt: at(4, 3).toISOString(), count: 7, failure: null };
  const broken = { ...daily, failure: { since: at(5, 3).toISOString(), problem: 'notWritable' as const } };
  const check = (status: Partial<BackupStatus>, now = NOON) => sendBackupNotice(ctx.db.orm, sendPush, { daily, copy: null, ...status }, now, log);

  it('tells every device once that backups fail, and again after a week', async () => {
    const status = { daily: broken };
    expect(await check(status)).toBe(false);
    await addDevice('iPhone');
    await addDevice('Mac', 'https://fcm.googleapis.com/x');
    expect(await check(status)).toBe(true);
    expect(sent.map((s) => s.device)).toEqual(['iPhone', 'Mac']);
    expect(sent[0]!.message).toEqual({
      title: 'Sicherung fehlgeschlagen',
      body: 'Der Ordner lässt sich nicht beschreiben. Letzte Sicherung am 04.01.2027.',
      path: '/settings',
    });
    expect(await check(status, at(5, 13))).toBe(false);
    expect(await check(status, at(12, 11))).toBe(false);
    expect(await check(status, at(12, 12))).toBe(true);
  });

  it('tells at once about the next failure, and which folder it is', async () => {
    await addDevice();
    await check({ daily: broken });
    expect(await check({})).toBe(false);
    expect(await check({ copy: { newestAt: null, count: 0, sameDisk: false, failure: { since: at(6, 3).toISOString(), problem: 'unreachable' } } }, at(6))).toBe(true);
    expect(sent.at(-1)!.message).toMatchObject({ title: 'Kopie der Sicherung fehlgeschlagen', body: 'Der Ordner ist nicht erreichbar.' });
  });

  it('stays silent at night and tries again when no device could be reached', async () => {
    await addDevice();
    const status = { daily: broken };
    expect(await check(status, at(5, 3))).toBe(false);
    failure = new Error('offline');
    expect(await check(status)).toBe(false);
    expect(log.error).toHaveBeenCalledOnce();
    expect(sent).toEqual([]);
    failure = undefined;
    expect(await check(status, at(5, 13))).toBe(true);
  });
});
