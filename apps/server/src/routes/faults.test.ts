import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'Volkswagen', model: 'Golf VII' } })).json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

describe('fault scan API', () => {
  it('stores read-outs and clears with a change log entry, newest first', async () => {
    const read = await inject('POST', `/api/vehicles/${vehicleId}/fault-scans`, {
      action: 'read',
      milOn: true,
      stored: ['P0171', 'P0301'],
      pending: ['P0420'],
      source: 'ELM327 v1.5',
    });
    expect(read.statusCode).toBe(201);
    expect(read.json()).toMatchObject({ milOn: true, stored: ['P0171', 'P0301'], pending: ['P0420'] });
    await inject('POST', `/api/vehicles/${vehicleId}/fault-scans`, { action: 'clear' });

    const scans = (await inject('GET', `/api/vehicles/${vehicleId}/fault-scans`)).json();
    expect(scans.map((s: { action: string }) => s.action)).toEqual(['clear', 'read']);
    expect(scans[0]).toMatchObject({ milOn: null, stored: [], pending: [] });

    const changes = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json();
    const labels = changes.filter((c: { entity: string }) => c.entity === 'fault').map((c: { label: string }) => c.label);
    expect(labels).toEqual(expect.arrayContaining(['P0171, P0301, P0420', 'Fehlerspeicher gelöscht']));

    expect((await inject('DELETE', `/api/fault-scans/${read.json().id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/fault-scans/${read.json().id}`)).statusCode).toBe(404);
  });

  it('validates codes and the vehicle', async () => {
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fault-scans`, { action: 'read', stored: ['X1234'] })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fault-scans`, { action: 'reset' })).statusCode).toBe(400);
    expect((await inject('POST', '/api/vehicles/missing/fault-scans', { action: 'read' })).statusCode).toBe(404);
    expect((await inject('GET', '/api/vehicles/missing/fault-scans')).statusCode).toBe(404);
  });
});
