import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (
    await ctx.app.inject({
      method: 'POST',
      url: '/api/vehicles',
      payload: { make: 'Volkswagen', model: 'Golf VII', purchasePriceCents: 2_500_000, purchaseDate: '2024-03-01' },
    })
  ).json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

describe('value API', () => {
  it('compares estimates with the money invested by their date', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/service`, { type: 'oil', title: 'Öl', date: '2025-02-01', costCents: 14_900 });
    await inject('POST', `/api/vehicles/${vehicleId}/value-estimates`, { date: '2026-12-01', valueCents: 2_200_000, source: ' mobile.de ' });
    await inject('POST', `/api/vehicles/${vehicleId}/value-estimates`, { date: '2024-12-01', valueCents: 2_400_000 });

    const value = (await inject('GET', `/api/vehicles/${vehicleId}/value`)).json();
    expect(value.invested).toEqual({ purchaseCents: 2_500_000, partsCents: 0, serviceCents: 14_900, totalCents: 2_514_900 });
    expect(value.estimates.map((e: { date: string; investedCents: number }) => [e.date, e.investedCents])).toEqual([
      ['2024-12-01', 2_500_000],
      ['2026-12-01', 2_514_900],
    ]);
    expect(value.estimates[1].source).toBe('mobile.de');
    expect(value.investedByDay).toEqual([
      { date: '2024-03-01', totalCents: 2_500_000 },
      { date: '2025-02-01', totalCents: 2_514_900 },
    ]);

    const changes = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json();
    expect(changes.some((c: { entity: string; label: string }) => c.entity === 'value' && c.label.startsWith('22.000,00'))).toBe(true);
  });

  it('deletes and validates estimates', async () => {
    const id = (await inject('POST', `/api/vehicles/${vehicleId}/value-estimates`, { date: '2026-12-01', valueCents: 1 })).json().id;
    expect((await inject('DELETE', `/api/value-estimates/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/value-estimates/${id}`)).statusCode).toBe(404);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/value-estimates`, { date: 'heute', valueCents: 1 })).statusCode).toBe(400);
    expect((await inject('GET', '/api/vehicles/missing/value')).statusCode).toBe(404);
  });
});
