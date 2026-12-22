import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from './test/context.js';

let ctx: TestContext | undefined;
let webDir: string | undefined;

afterEach(async () => {
  await ctx?.close();
  ctx = undefined;
  if (webDir) fs.rmSync(webDir, { recursive: true, force: true });
  webDir = undefined;
});

function makeWebDist(html: string): string {
  webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-web-'));
  fs.writeFileSync(path.join(webDir, 'index.html'), html);
  return webDir;
}

describe('GET /api/health', () => {
  it('reports ok when the database answers', async () => {
    ctx = await createTestContext();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok', database: 'ok' });
  });

  it('reports 503 when the database is closed', async () => {
    ctx = await createTestContext();
    ctx.db.sqlite.close();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', database: 'unavailable' });
  });
});

describe('routing', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    ctx = await createTestContext();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: 'Not Found' });
  });

  it('serves the web app shell for client-side routes', async () => {
    ctx = await createTestContext({ webDist: makeWebDist('<!doctype html><title>Virage</title>') });
    const res = await ctx.app.inject({ method: 'GET', url: '/vehicles/abc' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<title>Virage</title>');
  });

  it('does not serve the shell for unknown API routes even with a web build', async () => {
    ctx = await createTestContext({ webDist: makeWebDist('<!doctype html>') });
    const res = await ctx.app.inject({ method: 'GET', url: '/api/unknown' });
    expect(res.statusCode).toBe(404);
  });

  it('answers 404 for a missing build file instead of the shell', async () => {
    ctx = await createTestContext({ webDist: makeWebDist('<!doctype html>') });
    const res = await ctx.app.inject({ method: 'GET', url: '/assets/VehiclePage-old.js' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
  });
});

describe('failed requests', () => {
  it('says which field of a request is wrong', async () => {
    ctx = await createTestContext();
    const res = await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'VW', model: 'Golf', powerKw: 0 } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Bad Request');
    expect(res.json().message).toMatch(/^powerKw: /);
  });

  it('refuses a body that is not JSON', async () => {
    ctx = await createTestContext();
    const headers = { 'content-type': 'application/json' };
    const res = await ctx.app.inject({ method: 'POST', url: '/api/vehicles', headers, payload: '{' });
    expect(res.statusCode).toBe(400);
  });

  it('keeps the details of an unexpected error to itself', async () => {
    ctx = await createTestContext();
    ctx.db.sqlite.close();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/vehicles' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: 'Internal Server Error',
      message: 'the server could not process the request, see its log',
    });
  });
});
