import type { CustomPid, Dashboard } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
});
afterEach(() => ctx.close());

const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });
const PID = { name: 'Drehzahl (UDS)', unit: '1/min', request: '22f40c', header: '7E0', formula: '(A*256+B)/4', min: 0, max: 7000 };
const dial = (pid: string, warnFrom: number | null = null) => ({ pid, style: 'dial', warnFrom });

describe('own values', () => {
  it('are kept, changed and only read', async () => {
    const created = await call('POST', '/api/custom-pids', PID);
    expect(created.statusCode).toBe(201);
    const { id } = created.json<CustomPid>();
    expect(created.json()).toMatchObject({ ...PID, request: '22F40C' });
    expect((await call('PUT', `/api/custom-pids/${id}`, { ...PID, header: null, max: 8000 })).json()).toMatchObject({ header: null, max: 8000 });

    const wrong = [
      // Writing data, starting a routine, clearing the fault memory, resetting.
      ...['2EF40C00', '310101FF', '04', '1101', '22F4', 'ATZ'].map((request) => ({ request })),
      { header: '7DF' },
      { formula: 'process.exit()' },
      { min: 10, max: 10 },
    ];
    for (const patch of wrong) expect((await call('POST', '/api/custom-pids', { ...PID, ...patch })).statusCode, JSON.stringify(patch)).toBe(400);
    expect((await call('GET', '/api/custom-pids')).json()).toHaveLength(1);
  });

  it('leave the dashboards when they are deleted', async () => {
    const { id } = (await call('POST', '/api/custom-pids', PID)).json<CustomPid>();
    await call('POST', '/api/dashboards', { name: 'Nur UDS', gauges: [dial(id)] });
    await call('POST', '/api/dashboards', { name: 'Strecke', gauges: [dial(id), dial('5C', 120)] });
    expect((await call('DELETE', `/api/custom-pids/${id}`)).statusCode).toBe(204);
    const left = (await call('GET', '/api/dashboards')).json<Dashboard[]>();
    expect(left.map(({ name, gauges }) => [name, gauges])).toEqual([['Strecke', [dial('5C', 120)]]]);
    expect((await call('DELETE', `/api/custom-pids/${id}`)).statusCode).toBe(404);
  });
});

describe('dashboards', () => {
  it('keep the order of their gauges', async () => {
    const { id } = (await call('POST', '/api/dashboards', { name: 'Strecke', gauges: [dial('0C', 6500), dial('5C')] })).json<Dashboard>();
    const changed = await call('PUT', `/api/dashboards/${id}`, { name: 'Alltag', gauges: [{ pid: '5C', style: 'number' }, dial('0C')] });
    expect(changed.json()).toMatchObject({ name: 'Alltag', gauges: [{ pid: '5C', style: 'number', warnFrom: null }, dial('0C')] });
    expect((await call('DELETE', `/api/dashboards/${id}`)).statusCode).toBe(204);
    expect((await call('PUT', `/api/dashboards/${id}`, { name: 'x', gauges: [dial('0C')] })).statusCode).toBe(404);
  });

  it('need between one and six different values', async () => {
    for (const gauges of [[], [dial('0C'), dial('0C')], ['04', '05', '0B', '0C', '0D', '0E', '0F'].map((pid) => dial(pid))]) {
      expect((await call('POST', '/api/dashboards', { name: 'x', gauges })).statusCode).toBe(400);
    }
  });
});
