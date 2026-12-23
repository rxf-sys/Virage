import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/vehicles',
    payload: { make: 'Volkswagen', model: 'Golf VII', mileageKm: 10_000 },
  });
  vehicleId = res.json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

const first = { date: '2026-11-01', mileageKm: 10_000, volumeMl: 40_000, totalCents: 7_000, station: ' Aral ' };
const second = { date: '2026-11-20', mileageKm: 10_800, volumeMl: 52_000, totalCents: 9_100 };

describe('fuel API', () => {
  it('records fills, computes consumption and raises the mileage', async () => {
    const created = await inject('POST', `/api/vehicles/${vehicleId}/fuel`, first);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ station: 'Aral', fullTank: true });
    await inject('POST', `/api/vehicles/${vehicleId}/fuel`, second);

    const log = (await inject('GET', `/api/vehicles/${vehicleId}/fuel`)).json();
    expect(log.entries.map((e: { mileageKm: number }) => e.mileageKm)).toEqual([10_800, 10_000]);
    expect(log.stats).toMatchObject({ entryCount: 2, distanceKm: 800, avgLitresPer100Km: 6.5, centsPerKm: 11.38 });

    const vehicle = (await inject('GET', `/api/vehicles/${vehicleId}`)).json();
    expect(vehicle.mileageKm).toBe(10_800);

    const history = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json();
    expect(history.some((c: { entity: string; label: string }) => c.entity === 'fuel' && c.label === '01.11.2026')).toBe(true);
  });

  it('updates and deletes a fill', async () => {
    const id = (await inject('POST', `/api/vehicles/${vehicleId}/fuel`, first)).json().id;
    const patched = await inject('PATCH', `/api/fuel/${id}`, { fullTank: false, station: '' });
    expect(patched.json()).toMatchObject({ fullTank: false, station: null });
    expect((await inject('DELETE', `/api/fuel/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/fuel/${id}`)).statusCode).toBe(404);
    expect((await inject('GET', `/api/vehicles/${vehicleId}/fuel`)).json().entries).toEqual([]);
  });

  it('validates input', async () => {
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fuel`, { ...first, volumeMl: 0 })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fuel`, { date: '2026-11-01' })).statusCode).toBe(400);
    expect((await inject('POST', '/api/vehicles/missing/fuel', first)).statusCode).toBe(404);
    expect((await inject('PATCH', '/api/fuel/missing', { fullTank: true })).statusCode).toBe(404);
  });

  it('stores an entry once when the app sends it again', async () => {
    const id = '7b0a1a7e-6f0e-4a55-9b57-0f4f6f2f1a11';
    const url = `/api/vehicles/${vehicleId}/fuel`;
    const answers = [await inject('POST', url, { ...second, id }), await inject('POST', url, { ...second, id })];
    expect(answers.map((res) => res.json().id)).toEqual([id, id]);
    expect((await inject('GET', url)).json().entries).toHaveLength(1);

    const other = (await inject('POST', '/api/vehicles', { make: 'Audi', model: 'S3' })).json();
    expect((await inject('POST', `/api/vehicles/${other.id}/fuel`, { ...second, id })).statusCode).toBe(409);
    expect((await inject('POST', url, { ...second, id: '../x' })).statusCode).toBe(400);
  });
});
