import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { type CreatedAccessKey, type GarageState, todayIso, type Webhook } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendDueNotices } from '../notices.js';
import { createTestContext, type TestContext } from '../test/context.js';
import { postWebhook, type WebhookMessage } from '../webhooks.js';

const HOOK_URL = 'http://homeassistant.local:8123/api/webhook/abc';
let ctx: TestContext;
let failure: Error | undefined;
const sent: { url: string; message: WebhookMessage }[] = [];

const sendWebhook = async (url: string, message: WebhookMessage) => {
  if (failure) throw failure;
  sent.push({ url, message });
};

beforeEach(async () => {
  sent.length = 0;
  failure = undefined;
  ctx = await createTestContext({ sendWebhook });
});

afterEach(() => ctx.close());

const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });
const readState = (secret?: string) => ctx.app.inject({ method: 'GET', url: '/api/integrations/state', headers: secret ? { authorization: `Bearer ${secret}` } : {} });
const addVehicle = async () => (await call('POST', '/api/vehicles', { make: 'Audi', model: 'S3', licensePlate: 'M-XY 1', mileageKm: 98_000 })).json<{ id: string }>().id;
const isoIn = (days: number) => todayIso(new Date(Date.now() + days * 86_400_000));

describe('state for other systems', () => {
  it('needs a key, which opens nothing else and can be withdrawn', async () => {
    expect((await readState()).statusCode).toBe(401);
    const { id, secret } = (await call('POST', '/api/access-keys', { name: 'Home Assistant' })).json<CreatedAccessKey>();
    expect((await readState(secret)).statusCode).toBe(200);
    expect((await readState(`${secret}x`)).statusCode).toBe(401);
    const [listed] = (await call('GET', '/api/access-keys')).json();
    expect(listed).toEqual({ id, name: 'Home Assistant', createdAt: expect.any(String), lastUsedAt: expect.any(String) });

    const secured = await createTestContext({ appOrigin: 'https://virage.example' });
    const headers = { host: 'virage.example', authorization: `Bearer ${secret}` };
    expect((await secured.app.inject({ method: 'GET', url: '/api/vehicles', headers })).statusCode).toBe(401);
    expect((await secured.app.inject({ method: 'POST', url: '/api/access-keys', headers, payload: { name: 'x' } })).statusCode).toBe(401);
    await secured.close();

    expect((await call('DELETE', `/api/access-keys/${id}`)).statusCode).toBe(204);
    expect((await readState(secret)).statusCode).toBe(401);
  });

  it('sums up every vehicle without what identifies the owner', async () => {
    const id = await addVehicle();
    const today = isoIn(0);
    await call('POST', `/api/vehicles/${id}/fuel`, { date: today, mileageKm: 98_100, volumeMl: 40_000, totalCents: 7_250 });
    await call('POST', `/api/vehicles/${id}/service`, { type: 'oil', title: 'Ölwechsel', date: today, costCents: 14_900 });
    await call('POST', `/api/vehicles/${id}/reminders`, { type: 'hu', title: 'HU / AU', dueDate: isoIn(-2) });
    await call('POST', `/api/vehicles/${id}/reminders`, { type: 'oil', title: 'Ölwechsel', dueDate: isoIn(300) });
    await call('POST', '/api/stock', { name: 'Öl', unit: 'litre', amountMilli: 1000, minAmountMilli: 4000 });
    const project = (await call('POST', `/api/vehicles/${id}/projects`, { title: 'Stage 1' })).json<{ id: string }>();
    await call('POST', `/api/projects/${project.id}/parts`, { name: 'Downpipe' });

    const { secret } = (await call('POST', '/api/access-keys', { name: 'HA' })).json<CreatedAccessKey>();
    const response = await readState(secret);
    expect(response.json<GarageState>()).toEqual({
      version: expect.any(String),
      vehicles: [
        {
          id,
          name: 'Audi S3',
          mileageKm: 98_100,
          litresPer100Km: null,
          costsThisYear: 221.5,
          overdue: 1,
          dueSoon: 0,
          next: { title: 'HU / AU', status: 'overdue', date: isoIn(-2), daysLeft: -2, kmLeft: null },
          due: [expect.objectContaining({ title: 'HU / AU' }), expect.objectContaining({ title: 'Ölwechsel', status: 'ok' })],
        },
      ],
      overdue: 1,
      dueSoon: 0,
      partsToBuy: 1,
      partsOrdered: 0,
      lowStock: 1,
    });
    expect(response.body).not.toContain('M-XY');
  });
});

describe('webhooks', () => {
  const addHook = async (events: string[]) => (await call('POST', '/api/webhooks', { name: 'Home Assistant', url: HOOK_URL, events })).json<Webhook>();
  const listHooks = async () => (await call('GET', '/api/webhooks')).json<Webhook[]>();

  it('tells about changes in order', async () => {
    await addHook(['change']);
    const id = await addVehicle();
    await call('POST', `/api/vehicles/${id}/fuel`, { date: '2026-12-01', mileageKm: 98_400, volumeMl: 40_000, totalCents: 7_200 });
    await call('GET', `/api/vehicles/${id}`);
    await vi.waitFor(() => expect(sent).toHaveLength(3));
    expect(sent.map(({ message }) => [message.entity, message.action])).toEqual([['vehicle', 'create'], ['fuel', 'create'], ['vehicle', 'update']]);
    expect(sent[2]).toMatchObject({ url: HOOK_URL, message: { event: 'change', vehicle: { id, name: 'Audi S3' }, diff: { mileageKm: [98_000, 98_400] } } });
  });

  it('keeps why a message did not arrive', async () => {
    const { id } = await addHook(['due']);
    await addVehicle();
    failure = new Error('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND homeassistant.local') });
    const response = await call('POST', `/api/webhooks/${id}/test`);
    expect(response.statusCode).toBe(424);
    expect((await listHooks())[0]).toMatchObject({ lastSentAt: expect.any(String), lastError: 'getaddrinfo ENOTFOUND homeassistant.local' });

    failure = undefined;
    expect((await call('POST', `/api/webhooks/${id}/test`)).statusCode).toBe(204);
    expect((await listHooks())[0]!.lastError).toBeNull();
    // Changes were not asked for.
    expect(sent.map(({ message }) => message.event)).toEqual(['test']);
    expect((await call('DELETE', `/api/webhooks/${id}`)).statusCode).toBe(204);
    expect((await call('DELETE', `/api/webhooks/${id}`)).statusCode).toBe(404);
  });

  it('tells about due dates once, without any push device', async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const check = () => sendDueNotices(ctx.db.orm, { sendPush: vi.fn(), sendWebhook }, new Date(new Date().setHours(12)), log);
    const vehicleId = await addVehicle();
    await call('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'hu', title: 'HU / AU', dueDate: isoIn(3) });
    await addHook(['due']);
    failure = new Error('off');
    expect(await check()).toBe(0);
    failure = undefined;
    expect(await check()).toBe(1);
    expect(await check()).toBe(0);
    expect(sent).toEqual([
      {
        url: HOOK_URL,
        message: {
          event: 'due',
          message: { title: 'HU / AU ist bald fällig', body: 'Audi S3 · in 3 Tagen', path: `/vehicles/${vehicleId}?tab=service` },
          items: [{ kind: 'reminder', title: 'HU / AU', vehicle: { id: vehicleId, name: 'Audi S3' }, status: 'soon', date: isoIn(3), daysLeft: 3, kmLeft: null }],
        },
      },
    ]);
  });

  it('only takes web addresses and known events', async () => {
    for (const payload of [
      { name: 'x', url: 'file:///etc/passwd', events: ['due'] },
      { name: 'x', url: 'homeassistant.local', events: ['due'] },
      { name: 'x', url: HOOK_URL, events: [] },
      { name: 'x', url: HOOK_URL, events: ['login'] },
    ]) {
      expect((await call('POST', '/api/webhooks', payload)).statusCode).toBe(400);
    }
  });

  it('posts JSON and does not follow redirects', async () => {
    const bodies: string[] = [];
    const server = http.createServer((request, response) => {
      if (request.url === '/moved') return void response.writeHead(302, { location: '/ok' }).end();
      if (request.url === '/missing') return void response.writeHead(404).end('no');
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        bodies.push(`${request.method} ${request.headers['content-type']} ${body}`);
        response.end('ok');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await postWebhook(`${base}/ok`, { event: 'test' });
    await expect(postWebhook(`${base}/missing`, { event: 'test' })).rejects.toThrow('answered with status 404');
    await expect(postWebhook(`${base}/moved`, { event: 'test' })).rejects.toThrow();
    expect(bodies).toEqual(['POST application/json {"event":"test"}']);
    await new Promise((resolve) => server.close(resolve));
  });
});
