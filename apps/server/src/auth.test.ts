import { eq } from 'drizzle-orm';
import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { passkeys, sessions } from './db/schema.js';
import { createLoginCode, createSession } from './sessions.js';
import { createTestContext, type TestContext } from './test/context.js';

// The passkey ceremony itself runs in the browser tests (e2e/auth.spec.ts).
const appOrigin = 'https://virage.example.ts.net';
let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext({ appOrigin });
});

afterEach(async () => {
  vi.useRealTimers();
  await ctx.close();
});

const call = (method: InjectOptions['method'], url: string, { cookie, payload }: { cookie?: string; payload?: object } = {}) =>
  ctx.app.inject({ method, url, payload, headers: { host: 'virage.example.ts.net', ...(cookie && { cookie }) } });

const addPasskey = (id: string) =>
  ctx.db.orm.insert(passkeys).values({ id, publicKey: Buffer.from('key'), counter: 0, transports: [], name: id }).run();

const cookieFor = (passkeyId: string | null) => `virage_session=${createSession(ctx.db.orm, passkeyId)}`;

describe('login required', () => {
  it('protects every API route except health, status, login and the calendar with its secret address', async () => {
    // The tree nests by path segment, four characters per level: "│   └── /:id (GET, HEAD, PATCH)".
    const parents: string[] = [];
    const routes: { method: 'GET'; url: string }[] = [];
    for (const [, indent, segment, methods] of ctx.app.printRoutes({ commonPrefix: false }).matchAll(/^([│ ]*)[├└]── (\S+)(?: \(([A-Z, ]+)\))?/gm)) {
      const depth = indent!.length / 4;
      parents[depth] = (depth > 0 ? parents[depth - 1]! : '') + segment!;
      for (const method of methods?.split(', ') ?? []) routes.push({ method: method as 'GET', url: parents[depth]! });
    }
    expect(routes.length).toBeGreaterThan(60);
    const open: string[] = [];
    for (const { method, url } of routes) {
      const { statusCode } = await call(method, url.replace(/:\w+/g, 'x'));
      if (statusCode !== 401) open.push(`${method} ${url} ${statusCode}`);
    }
    expect(open.sort()).toEqual([
      'GET /api/auth 200',
      'GET /api/calendar/:token/virage.ics 404',
      'GET /api/health 200',
      'HEAD /api/auth 200',
      'HEAD /api/calendar/:token/virage.ics 404',
      'HEAD /api/health 200',
      'POST /api/auth/code 400',
      'POST /api/auth/login 400',
      'POST /api/auth/login/options 200',
    ]);
  });

  it('answers 401 without a valid session', async () => {
    for (const [method, url] of [
      ['GET', '/api/vehicles'],
      ['GET', '/api/backup'],
      ['GET', '/api/backup/status'],
      ['GET', '/api/files/x'],
      ['DELETE', '/api/vehicles/x'],
      ['GET', '/api/auth/passkeys'],
      ['POST', '/api/auth/passkeys/options'],
      ['POST', '/api/auth/logout'],
    ] as const) {
      expect([url, (await call(method, url)).statusCode]).toEqual([url, 401]);
    }
    expect((await call('GET', '/%61pi/vehicles')).statusCode).toBe(401);
    expect((await call('GET', '/api/vehicles', { cookie: 'virage_session=wrong' })).statusCode).toBe(401);
    expect((await call('GET', '/api/health')).statusCode).toBe(200);
    expect((await call('GET', '/api/auth')).json()).toEqual({ required: true, authenticated: false, hasPasskeys: false });
  });

  it('is off without APP_ORIGIN', async () => {
    const open = await createTestContext();
    expect((await open.app.inject('/api/auth')).json()).toEqual({ required: false });
    expect((await open.app.inject('/api/vehicles')).statusCode).toBe(200);
    expect((await open.app.inject({ method: 'POST', url: '/api/auth/code', payload: { code: 'x' } })).statusCode).toBe(404);
    await open.close();
  });
});

describe('login code', () => {
  const redeem = (code: string) => call('POST', '/api/auth/code', { payload: { code } });

  it('logs in once, however it is typed', async () => {
    const code = createLoginCode(ctx.db.orm);
    expect(code).toMatch(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    const res = await redeem(` ${code.toLowerCase().replace('-', ' ')} `);
    expect(res.statusCode).toBe(204);
    const header = String(res.headers['set-cookie']);
    expect(header).toMatch(/^virage_session=[\w-]{43}; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Strict; Secure$/);

    const cookie = header.split(';')[0]!;
    expect((await call('GET', '/api/vehicles', { cookie })).statusCode).toBe(200);
    expect((await redeem(code)).statusCode).toBe(401);

    expect((await call('POST', '/api/auth/logout', { cookie })).statusCode).toBe(204);
    expect((await call('GET', '/api/vehicles', { cookie })).statusCode).toBe(401);
  });

  it('expires after 15 minutes and is replaced by a newer one', async () => {
    const first = createLoginCode(ctx.db.orm);
    const second = createLoginCode(ctx.db.orm);
    expect((await redeem(first)).statusCode).toBe(401);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * 60 * 1000 });
    expect((await redeem(second)).statusCode).toBe(401);
  });

  it('is not usable as a session cookie', async () => {
    const code = createLoginCode(ctx.db.orm).replace('-', '');
    expect((await call('GET', '/api/vehicles', { cookie: `virage_session=${code}` })).statusCode).toBe(401);
  });

  it('allows ten attempts a minute', async () => {
    for (let i = 0; i < 10; i++) expect((await redeem('AAAAA-AAAAA')).statusCode).toBe(401);
    expect((await redeem(createLoginCode(ctx.db.orm))).statusCode).toBe(429);
    // Everything else keeps working.
    expect((await call('GET', '/api/vehicles', { cookie: cookieFor(null) })).statusCode).toBe(200);
  });
});

describe('sessions', () => {
  it('last 30 days from the last use', async () => {
    const cookie = cookieFor(null);
    const get = () => call('GET', '/api/vehicles', { cookie });
    expect((await get()).headers['set-cookie']).toBeUndefined();

    const start = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: start + 20 * 24 * 60 * 60 * 1000 });
    expect((await get()).headers['set-cookie']).toContain('Max-Age=2592000');
    vi.setSystemTime(start + 45 * 24 * 60 * 60 * 1000);
    expect((await get()).statusCode).toBe(200);
    vi.setSystemTime(start + 80 * 24 * 60 * 60 * 1000);
    expect((await get()).statusCode).toBe(401);
  });

  it('stores no usable secret', () => {
    const secret = createSession(ctx.db.orm, null);
    expect(JSON.stringify(ctx.db.orm.select().from(sessions).all())).not.toContain(secret);
  });
});

describe('passkeys', () => {
  it('removing one ends its sessions, but the last one stays', async () => {
    addPasskey('phone');
    addPasskey('mac');
    const phone = cookieFor('phone');
    const mac = cookieFor('mac');
    expect((await call('GET', '/api/auth/passkeys', { cookie: mac })).json()).toMatchObject([
      { id: 'phone', current: false },
      { id: 'mac', current: true },
    ]);
    expect((await call('DELETE', '/api/auth/passkeys/phone', { cookie: mac })).statusCode).toBe(204);
    expect((await call('GET', '/api/vehicles', { cookie: phone })).statusCode).toBe(401);
    expect((await call('DELETE', '/api/auth/passkeys/mac', { cookie: mac })).statusCode).toBe(409);
    expect(ctx.db.orm.select().from(sessions).where(eq(sessions.passkeyId, 'phone')).all()).toEqual([]);
  });

  it('rejects made-up responses', async () => {
    addPasskey('phone');
    const response = { id: 'phone', rawId: 'phone', type: 'public-key', response: {} };
    expect((await call('POST', '/api/auth/login', { payload: response })).statusCode).toBe(401);
    expect((await call('POST', '/api/auth/login', { payload: { ...response, id: 'unknown' } })).statusCode).toBe(401);
    expect((await call('POST', '/api/auth/login', { payload: {} })).statusCode).toBe(400);
    const register = await call('POST', '/api/auth/passkeys', { cookie: cookieFor(null), payload: { name: 'Mac', response } });
    expect(register.statusCode).toBe(400);
  });
});
