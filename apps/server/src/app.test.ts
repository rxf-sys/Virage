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
});
