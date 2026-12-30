import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';
import { readZip } from '../test/zip.js';

let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext();
});

afterEach(async () => {
  await ctx.close();
});

it('tells how the automatic backups are doing', async () => {
  expect((await ctx.app.inject({ method: 'GET', url: '/api/backup/status' })).json()).toEqual({ daily: null, copy: null });
  const status = { daily: { newestAt: '2026-12-29T02:00:12.000Z', count: 7, failure: null }, copy: null };
  const other = await createTestContext({ backupStatus: () => status });
  expect((await other.app.inject({ method: 'GET', url: '/api/backup/status' })).json()).toEqual(status);
  await other.close();
});

describe('GET /api/backup', () => {
  it('contains the database and every upload', async () => {
    const vehicle = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'Volkswagen', model: 'Golf VII' } })).json();
    const { payload, headers } = multipartFile('schein.pdf', 'application/pdf', Buffer.from('%PDF-1.4 test'));
    const upload = await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicle.id}/files?category=registration`, payload, headers });
    expect(upload.statusCode).toBe(201);

    const res = await ctx.app.inject({ method: 'GET', url: '/api/backup' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="virage-backup-\d{4}-\d{2}-\d{2}\.zip"$/);

    const files = readZip(res.rawPayload);
    const uploads = [...files.keys()].filter((name) => name.startsWith('uploads/'));
    expect(uploads).toHaveLength(1);
    expect(files.get(uploads[0] as string)?.toString()).toBe('%PDF-1.4 test');
    expect(JSON.parse(files.get('backup.json')?.toString() ?? '{}')).toMatchObject({ app: 'virage', uploads: 1 });

    const restored = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'virage-restore-')), 'virage.db');
    fs.writeFileSync(restored, files.get('virage.db') as Buffer);
    const db = new Database(restored, { readonly: true });
    expect(db.prepare('SELECT model FROM vehicles').all()).toEqual([{ model: 'Golf VII' }]);
    db.close();
    fs.rmSync(path.dirname(restored), { recursive: true, force: true });
  });

  it('works before anything was uploaded', async () => {
    const files = readZip((await ctx.app.inject({ method: 'GET', url: '/api/backup' })).rawPayload);
    expect([...files.keys()]).toEqual(['virage.db', 'backup.json']);
  });
});
