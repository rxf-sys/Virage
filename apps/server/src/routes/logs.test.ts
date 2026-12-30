import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('large measurements', () => {
  /** Calls the API and tells whether the measurements were read from the database for it. */
  async function readsSeries(method: 'GET' | 'PATCH' | 'DELETE', url: string, payload?: object) {
    const prepare = vi.spyOn(ctx.db.sqlite, 'prepare');
    const res = await ctx.app.inject({ method, url, payload });
    const statements = prepare.mock.calls.map(([sql]) => sql);
    prepare.mockRestore();
    expect(res.statusCode).toBeLessThan(300);
    expect(statements.join()).toContain('"logs"');
    return statements.some((sql) => sql.includes('"series"'));
  }

  it('are only read to show a log', async () => {
    const log = (await upload('a.csv', UDS)).json<{ id: string; fileUrl: string }>();
    expect(await readsSeries('GET', `/api/logs/${log.id}`)).toBe(true);
    expect(await readsSeries('GET', `/api/vehicles/${vehicleId}/logs`)).toBe(false);
    expect(await readsSeries('GET', log.fileUrl)).toBe(false);
    expect(await readsSeries('PATCH', `/api/logs/${log.id}`, { title: 'Serie' })).toBe(false);
    expect(await readsSeries('DELETE', `/api/logs/${log.id}`)).toBe(false);
  });

  it('are read once to find the runs', async () => {
    await upload('a.csv', UDS);
    const url = `/api/vehicles/${vehicleId}/performance`;
    expect(await readsSeries('GET', url)).toBe(true);
    expect(await readsSeries('GET', url)).toBe(false);
    await upload('b.csv', UDS);
    expect(await readsSeries('GET', url)).toBe(true);
  });
});

describe('recorded live logs', () => {
  const body = {
    title: 'Live 16.12.',
    recordedAt: '2026-12-16T09:15:00',
    source: 'Virage Live · ELM327 v1.5',
    channels: [
      { name: 'Drehzahl', unit: '1/min' },
      { name: 'Kühlmitteltemperatur', unit: '°C' },
    ],
    series: [
      [
        [0, 0.2, 0.4],
        [820, 1500, 2400],
      ],
      [[0.1], [90]],
    ],
  };
  const post = (payload: object) => ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/logs/recorded`, payload });

  it('stores a live recording as a re-importable VCDS-style CSV', async () => {
    const res = await post(body);
    expect(res.statusCode).toBe(201);
    const log = res.json();
    expect(log).toMatchObject({ format: 'obd', recordedAt: '2026-12-16T09:15:00', source: 'Virage Live · ELM327 v1.5', durationS: 0.4 });
    expect(log.channels.map((c: { name: string; unit: string }) => `${c.name} [${c.unit}]`)).toEqual([
      'Drehzahl [1/min]',
      'Kühlmitteltemperatur [°C]',
    ]);
    const full = (await ctx.app.inject({ method: 'GET', url: `/api/logs/${log.id}` })).json();
    expect(full.series.c0).toEqual(body.series[0]);
    expect(full.series.c1).toEqual([[0.1], [90]]);

    const csv = (await ctx.app.inject({ method: 'GET', url: log.fileUrl })).body;
    expect(csv.split('\r\n')[0]).toBe('Wednesday,16,December,2026,09:15:00,Virage Live · ELM327 v1.5');
    const { payload, headers } = multipartFile('again.csv', 'text/csv', Buffer.from(csv));
    const reimport = await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/logs`, payload, headers });
    expect(reimport.json().channels).toEqual(log.channels);
  });

  it('measures acceleration runs on the speed channel per log and per vehicle', async () => {
    const times = Array.from({ length: 16 }, (_, i) => i * 0.5);
    const speeds = [0, 0, 5, 18, 30, 42, 53, 63, 72, 80, 87, 93, 98, 102, 106, 110];
    const log = (
      await post({ ...body, channels: [{ name: 'Geschwindigkeit', unit: 'km/h' }], series: [[times, speeds]] })
    ).json();
    const full = (await ctx.app.inject({ method: 'GET', url: `/api/logs/${log.id}` })).json();
    expect(full.performance).toEqual([{ segment: '0-100', seconds: 5.65, startT: 0.6, endKmh: 100, maxGapS: 0.5 }]);
    await post(body);

    const perf = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/performance` })).json();
    expect(perf).toHaveLength(1);
    expect(perf[0]).toMatchObject({ logId: log.id, versionId: null, runs: [{ segment: '0-100', seconds: 5.65 }] });
    expect((await ctx.app.inject({ method: 'GET', url: '/api/vehicles/missing/performance' })).statusCode).toBe(404);
  });

  it('validates the recording', async () => {
    expect((await post({ ...body, series: [body.series[0]] })).statusCode).toBe(400);
    expect((await post({ ...body, series: [[[0, 1], [1]], body.series[1]] })).statusCode).toBe(400);
    expect((await post({ ...body, recordedAt: 'gestern' })).statusCode).toBe(400);
    expect((await post({ ...body, series: [[[], []], [[], []]] })).statusCode).toBe(422);
  });
});
