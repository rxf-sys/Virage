import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { openDatabase, type Db } from './db/client.js';

let db: Db | undefined;
let tmpDir: string | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  tmpDir = undefined;
});

describe('GET /api/health', () => {
  it('reports ok when the database answers', async () => {
    db = openDatabase(':memory:');
    const app = await buildApp({ db });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok', database: 'ok' });
  });

  it('reports 503 when the database is closed', async () => {
    const closed = openDatabase(':memory:');
    closed.close();
    const app = await buildApp({ db: closed });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', database: 'unavailable' });
  });
});

describe('routing', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    db = openDatabase(':memory:');
    const app = await buildApp({ db });
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: 'Not Found' });
  });

  it('serves the web app shell for client-side routes', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-web-'));
    fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><title>Virage</title>');
    db = openDatabase(':memory:');
    const app = await buildApp({ db, webDist: tmpDir });
    const res = await app.inject({ method: 'GET', url: '/garage/golf' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<title>Virage</title>');
  });

  it('does not serve the shell for unknown API routes even with a web build', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-web-'));
    fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html>');
    db = openDatabase(':memory:');
    const app = await buildApp({ db, webDist: tmpDir });
    const res = await app.inject({ method: 'GET', url: '/api/vehicles' });
    expect(res.statusCode).toBe(404);
  });
});
