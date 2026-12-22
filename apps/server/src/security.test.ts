import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isPrivateHost, isSameOrigin } from './security.js';
import { createTestContext, type TestContext } from './test/context.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.close();
  ctx = undefined;
});

describe('isPrivateHost', () => {
  it.each(['192.168.1.20', '[fd00::1]', 'localhost', 'nas', 'virage.local', 'garage.fritz.box', 'virage.example.ts.net'])('accepts %s', (host) => {
    expect(isPrivateHost(host)).toBe(true);
  });

  it.each(['attacker.example', 'local.attacker.example', '192.168.1.20.nip.io'])('rejects %s', (host) => {
    expect(isPrivateHost(host)).toBe(false);
  });
});

describe('isSameOrigin', () => {
  it.each<[boolean, Record<string, string>]>([
    [true, { host: '10.0.0.5:3000', origin: 'http://10.0.0.5:3000' }],
    [true, { host: '10.0.0.5:3000' }],
    [true, { host: 'localhost:3000', origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' }],
    [false, { host: '10.0.0.5:3000', origin: 'https://attacker.example' }],
    [false, { host: '10.0.0.5:3000', origin: 'http://10.0.0.5:8080' }],
    [false, { host: '10.0.0.5:3000', origin: 'null' }],
    [false, { host: 'localhost:3000', origin: 'http://localhost:3000', 'sec-fetch-site': 'cross-site' }],
  ])('is %s for %o', (expected, headers) => {
    expect(isSameOrigin(headers)).toBe(expected);
  });
});

describe('without APP_ORIGIN', () => {
  const vehicle = { make: 'VW', model: 'Golf' };

  it('refuses changes sent from another website', async () => {
    ctx = await createTestContext();
    const post = (headers: Record<string, string>) => ctx!.app.inject({ method: 'POST', url: '/api/vehicles', payload: vehicle, headers });
    expect((await post({ origin: 'https://attacker.example' })).statusCode).toBe(403);
    expect((await post({ host: '10.0.0.5:3000', origin: 'http://10.0.0.5:3000' })).statusCode).toBe(201);
  });

  it('refuses public host names unless they are allowed', async () => {
    ctx = await createTestContext({ allowedHosts: ['garage.example'] });
    const get = (host: string) => ctx!.app.inject({ method: 'GET', url: '/api/vehicles', headers: { host } });
    expect((await get('attacker.example')).statusCode).toBe(421);
    expect((await get('garage.example')).statusCode).toBe(200);
    expect((await get('192.168.1.20:3000')).statusCode).toBe(200);
  });
});

describe('with APP_ORIGIN', () => {
  it('sends pages to the right address and refuses API calls and foreign hosts', async () => {
    ctx = await createTestContext({ appOrigin: 'https://virage.example.ts.net' });
    const get = (url: string, host: string) => ctx!.app.inject({ method: 'GET', url, headers: { host } });
    const page = await get('/vehicles/1?tab=fuel', '192.168.1.20:3000');
    expect(page.statusCode).toBe(302);
    expect(page.headers.location).toBe('https://virage.example.ts.net/vehicles/1?tab=fuel');
    expect((await get('/api/vehicles', '192.168.1.20:3000')).statusCode).toBe(421);
    expect((await get('/api/health', '127.0.0.1:3000')).statusCode).toBe(200);
  });
});

describe('security headers', () => {
  it('allow the inline script of the page by its hash and nothing else inline', async () => {
    const webDist = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-web-'));
    fs.writeFileSync(path.join(webDist, 'index.html'), '<!doctype html><script>theme()</script><script type="module" src="/a.js"></script>');
    ctx = await createTestContext({ webDist });
    const { headers } = await ctx.app.inject({ method: 'GET', url: '/' });
    const hash = createHash('sha256').update('theme()').digest('base64');
    expect(headers['content-security-policy']).toContain(`script-src 'self' 'wasm-unsafe-eval' 'sha256-${hash}';`);
    expect(headers['content-security-policy']).not.toContain('unsafe-inline');
    // Would break access over plain http in the local network.
    expect(headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(headers['strict-transport-security']).toBeUndefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
    fs.rmSync(webDist, { recursive: true });
  });
});
