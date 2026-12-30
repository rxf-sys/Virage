import type { Change, FixedCost, VehicleCosts } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, payload });
const insurance = { kind: 'insurance', title: 'HUK Vollkasko', amountCents: 24_000, intervalMonths: 6, startsOn: '2025-01-01' };

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await inject('POST', '/api/vehicles', { make: 'Audi', model: 'S3', fuelType: 'petrol', displacementCcm: 1984, co2GPerKm: 162 })).json<{ id: string }>().id;
});
afterEach(() => ctx.close());

describe('fixed costs API', () => {
  it('adds, changes and deletes a cost and writes the history', async () => {
    const created = await inject('POST', `/api/vehicles/${vehicleId}/fixed-costs`, insurance);
    expect(created.statusCode).toBe(201);
    const { id } = created.json<FixedCost>();
    expect(created.json()).toMatchObject({ ...insurance, endsOn: null, notes: null });

    expect((await inject('PATCH', `/api/fixed-costs/${id}`, { endsOn: '2024-12-31' })).statusCode).toBe(400);
    expect((await inject('PATCH', `/api/fixed-costs/${id}`, { endsOn: '2025-12-31' })).json<FixedCost>().endsOn).toBe('2025-12-31');
    expect((await inject('GET', `/api/vehicles/${vehicleId}/fixed-costs`)).json<FixedCost[]>()).toHaveLength(1);
    expect((await inject('DELETE', `/api/fixed-costs/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/fixed-costs/${id}`)).statusCode).toBe(404);

    const changes = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json<Change[]>().filter((c) => c.entity === 'fixedCost');
    expect(changes.map((c) => c.action).sort()).toEqual(['create', 'delete', 'update']);
  });

  it('rejects unknown intervals and does not store a wrong period', async () => {
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fixed-costs`, { ...insurance, intervalMonths: 5 })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/fixed-costs`, { ...insurance, endsOn: '2024-01-01' })).statusCode).toBe(400);
    expect((await inject('GET', `/api/vehicles/${vehicleId}/fixed-costs`)).json()).toEqual([]);
  });

  it('counts payments in the year they were due and the costs per kilometre', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/fixed-costs`, { ...insurance, endsOn: '2025-12-31' });
    await inject('POST', `/api/vehicles/${vehicleId}/service`, { type: 'oil', title: 'Öl', date: '2025-01-01', mileageKm: 50_000, costCents: 10_000 });
    await inject('POST', `/api/vehicles/${vehicleId}/service`, { type: 'hu', title: 'HU', date: '2026-01-01', mileageKm: 60_000, costCents: 15_000 });
    const costs = (await inject('GET', `/api/vehicles/${vehicleId}/costs`)).json<VehicleCosts>();
    expect(costs.totalFixedCents).toBe(48_000);
    expect(costs.byYear).toEqual([
      { year: 2026, serviceCents: 15_000, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 15_000 },
      { year: 2025, serviceCents: 10_000, partsCents: 0, fixedCents: 48_000, fuelCents: 0, totalCents: 58_000 },
    ]);
    expect(costs.running).toMatchObject({ distanceKm: 10_000, fuelCentsPerKm: null, serviceCentsPerKm: 1.5 });
    expect(costs.running!.fixedCentsPerKm).toBeCloseTo(4.8, 1);
  });
});
