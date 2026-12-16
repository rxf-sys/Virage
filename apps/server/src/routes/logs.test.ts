import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../test/fixtures');
const UDS = fs.readFileSync(path.join(fixtures, 'vcds-uds.csv'));

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'VW', model: 'Golf' } })).json().id;
});

afterEach(async () => {
  await ctx.close();
});

const upload = (name: string, content: Buffer, query = '') => {
  const { payload, headers } = multipartFile(name, 'text/csv', content);
  return ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/logs${query}`, payload, headers });
};

describe('logs API', () => {
  it('imports a VCDS log, stores the original and serves the series', async () => {
    const res = await upload('LOG-01-011-115.CSV', UDS);
    expect(res.statusCode).toBe(201);
    const log = res.json();
    expect(log).toMatchObject({
      title: 'LOG-01-011-115',
      format: 'vcds',
      recordedAt: '2026-12-14T10:05:33',
      durationS: 1.5,
      sampleCount: 4,
      versionId: null,
    });
    expect(log.channels).toHaveLength(3);
    expect(log.series).toBeUndefined();
    expect(log.storageName).toBeUndefined();

    const full = (await ctx.app.inject({ method: 'GET', url: `/api/logs/${log.id}` })).json();
    expect(full.series.c0).toEqual([
      [0, 0.5, 1, 1.5],
      [850, 2500, 4800, 5200],
    ]);

    const file = await ctx.app.inject({ method: 'GET', url: log.fileUrl });
    expect(file.headers['content-disposition']).toContain('LOG-01-011-115.CSV');
    expect(file.rawPayload.equals(UDS)).toBe(true);

    const list = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/logs` })).json();
    expect(list.map((l: { id: string }) => l.id)).toEqual([log.id]);
  });

  it('links a log to a version of the same vehicle only', async () => {
    const version = (await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/versions`, payload: { label: 'Serie' } })).json();
    expect((await upload('a.csv', UDS, `?versionId=${version.id}&title=Messfahrt%20Serie`)).json()).toMatchObject({
      versionId: version.id,
      title: 'Messfahrt Serie',
    });
    expect((await upload('a.csv', UDS, '?versionId=other')).statusCode).toBe(400);
  });

  it('rejects other files and logs it cannot read', async () => {
    expect((await upload('scan.pdf', Buffer.from('%PDF'))).statusCode).toBe(415);
    const bad = await upload('bad.csv', Buffer.from('a,b\n1,2\n'));
    expect(bad.statusCode).toBe(422);
    expect(bad.json().message).toMatch(/TIME STAMP/);
    expect(fs.existsSync(path.join(ctx.uploadsDir, vehicleId, 'logs'))).toBe(false);
  });

  it('updates, logs changes and deletes the stored file', async () => {
    const log = (await upload('a.csv', UDS)).json();
    const patched = await ctx.app.inject({ method: 'PATCH', url: `/api/logs/${log.id}`, payload: { title: ' Vmax ', notes: ' ' } });
    expect(patched.json()).toMatchObject({ title: 'Vmax', notes: null });
    expect((await ctx.app.inject({ method: 'PATCH', url: `/api/logs/${log.id}`, payload: { title: '  ' } })).statusCode).toBe(400);

    const dir = path.join(ctx.uploadsDir, vehicleId, 'logs');
    expect(fs.readdirSync(dir)).toHaveLength(1);
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/logs/${log.id}` })).statusCode).toBe(204);
    expect(fs.readdirSync(dir)).toHaveLength(0);
    expect((await ctx.app.inject({ method: 'GET', url: `/api/logs/${log.id}` })).statusCode).toBe(404);

    const changes = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/changes` })).json();
    expect(changes.slice(0, 3).map((c: { entity: string; action: string }) => `${c.entity}:${c.action}`)).toEqual([
      'log:delete',
      'log:update',
      'log:create',
    ]);
  });
});
