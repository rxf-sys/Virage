import type { CostSummary, CreatedAccessKey, GarageCosts, GarageState, VehicleCosts } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { summarizeCosts } from './costs.js';
import { createTestContext, type TestContext } from './test/context.js';

describe('summarizeCosts', () => {
  it('groups costs by year and kind, and service by type', () => {
    const summary = summarizeCosts(
      {
        service: [
          { date: '2026-05-01', type: 'oil', costCents: 10_000 },
          { date: '2025-05-01', type: 'oil', costCents: 9_000 },
          { date: '2026-06-01', type: 'hu', costCents: 14_000 },
          { date: '2026-07-01', type: 'other', costCents: null },
        ],
        parts: [
          { status: 'installed', priceCents: 50_000, quantity: 1, installedAt: '2026-04-01', createdAt: '2026-01-01T00:00:00Z' },
          { status: 'ordered', priceCents: 1_000, quantity: 4, installedAt: null, createdAt: '2025-12-01T00:00:00Z' },
          { status: 'planned', priceCents: 99_999, quantity: 1, installedAt: null, createdAt: '2026-01-01T00:00:00Z' },
        ],
        fixed: [{ amountCents: 1_000, intervalMonths: 6, startsOn: '2025-07-01', endsOn: null }],
        fuel: [
          { date: '2026-06-28', totalCents: 7_000 },
          { date: '2026-01-02', totalCents: 500 },
          { date: '2024-12-31', totalCents: 6_000 },
        ],
      },
      '2026-06-30',
    );
    expect(summary).toEqual({
      totalServiceCents: 33_000,
      totalPartsCents: 54_000,
      totalFixedCents: 2_000,
      totalFuelCents: 13_500,
      totalCents: 102_500,
      byYear: [
        { year: 2026, serviceCents: 24_000, partsCents: 50_000, fixedCents: 1_000, fuelCents: 7_500, totalCents: 82_500 },
        { year: 2025, serviceCents: 9_000, partsCents: 4_000, fixedCents: 1_000, fuelCents: 0, totalCents: 14_000 },
        { year: 2024, serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 6_000, totalCents: 6_000 },
      ],
      byMonth: expect.any(Array),
      lastTwelveMonths: { serviceCents: 24_000, partsCents: 54_000, fixedCents: 2_000, fuelCents: 7_500, totalCents: 87_500 },
      twelveMonthsBefore: { serviceCents: 9_000, partsCents: 0, fixedCents: 0, fuelCents: 6_000, totalCents: 15_000 },
      byServiceType: [
        { type: 'oil', cents: 19_000 },
        { type: 'hu', cents: 14_000 },
      ],
    });
  });

  it('counts a part without an install date on the day it was entered, also shortly after midnight', () => {
    vi.stubEnv('TZ', 'Europe/Berlin');
    const part = { status: 'ordered' as const, priceCents: 5_000, quantity: 1, installedAt: null, createdAt: '2026-12-31T23:30:00.000Z' };
    expect(summarizeCosts({ service: [], parts: [part], fixed: [], fuel: [] }, '2027-01-01').byYear).toMatchObject([{ year: 2027, partsCents: 5_000 }]);
    vi.unstubAllEnvs();
  });

  it('lists the last twelve months across the turn of the year, also those without costs, and adds up the twelve before them', () => {
    const fuel = [
      { date: '2025-01-31', totalCents: 1 },
      { date: '2025-02-01', totalCents: 2 },
      { date: '2026-01-31', totalCents: 4 },
      { date: '2026-02-01', totalCents: 8 },
      { date: '2026-12-30', totalCents: 16 },
      { date: '2027-01-02', totalCents: 32 },
      // Entered ahead of time: the current month counts as a whole, the next one not yet.
      { date: '2027-01-31', totalCents: 64 },
      { date: '2027-02-01', totalCents: 128 },
    ];
    const { byMonth, lastTwelveMonths, twelveMonthsBefore } = summarizeCosts({ service: [], parts: [], fixed: [], fuel }, '2027-01-02');
    expect(byMonth.map(({ month, fuelCents, totalCents }) => [month, fuelCents, totalCents])).toEqual([
      ['2026-02', 8, 8], ['2026-03', 0, 0], ['2026-04', 0, 0], ['2026-05', 0, 0], ['2026-06', 0, 0], ['2026-07', 0, 0],
      ['2026-08', 0, 0], ['2026-09', 0, 0], ['2026-10', 0, 0], ['2026-11', 0, 0], ['2026-12', 16, 16], ['2027-01', 96, 96],
    ]);
    expect(lastTwelveMonths).toEqual({ serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 120, totalCents: 120 });
    expect(twelveMonthsBefore).toMatchObject({ fuelCents: 6, totalCents: 6 });
  });

  it('is empty without any costs', () => {
    const { byMonth, ...summary } = summarizeCosts({ service: [], parts: [], fixed: [], fuel: [] }, '2026-06-30');
    expect(summary).toMatchObject({ totalCents: 0, byYear: [], lastTwelveMonths: { totalCents: 0 }, twelveMonthsBefore: { totalCents: 0 }, byServiceType: [] });
    expect(byMonth.map(({ totalCents }) => totalCents)).toEqual(Array(12).fill(0));
  });
});

describe('costs of the garage', () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(async () => {
    vi.useRealTimers();
    await ctx.close();
  });

  const get = async <T>(url: string, headers = {}) => (await ctx.app.inject({ method: 'GET', url, headers })).json<T>();
  const post = async <T = { id: string }>(url: string, payload: object) => (await ctx.app.inject({ method: 'POST', url, payload })).json<T>();

  it('come to the same sum on the pages and for other systems', async () => {
    const year = new Date().getFullYear();
    const day = `${year}-01-01`;
    for (const [make, factor] of [['VW', 1], ['Audi', 3]] as const) {
      const { id } = await post('/api/vehicles', { make, model: 'Test' });
      await post(`/api/vehicles/${id}/fuel`, { date: day, mileageKm: 98_100, volumeMl: 40_000, totalCents: 7_250 * factor });
      await post(`/api/vehicles/${id}/service`, { type: 'oil', title: 'Ölwechsel', date: day, costCents: 14_901 * factor });
      await post(`/api/vehicles/${id}/fixed-costs`, { kind: 'tax', title: 'Steuer', amountCents: 12_800 * factor, intervalMonths: 12, startsOn: day });
      const project = await post(`/api/vehicles/${id}/projects`, { title: 'Stage 1' });
      await post(`/api/projects/${project.id}/parts`, { name: 'Downpipe', status: 'installed', installedAt: day, priceCents: 20_000 * factor });
    }
    const { secret } = await post<CreatedAccessKey>('/api/access-keys', { name: 'Home Assistant' });
    const state = await get<GarageState>('/api/integrations/state', { authorization: `Bearer ${secret}` });
    const ofYear = (costs: CostSummary) => costs.byYear.find((entry) => entry.year === year)!.totalCents;

    expect(state.vehicles.map((vehicle) => vehicle.costsThisYear)).toEqual([549.51, 1648.53]);
    for (const vehicle of state.vehicles) {
      expect(ofYear(await get<VehicleCosts>(`/api/vehicles/${vehicle.id}/costs`)) / 100).toBe(vehicle.costsThisYear);
    }
    const all = await get<GarageCosts>('/api/costs');
    expect(ofYear(all) / 100).toBe(549.51 + 1648.53);
    expect(all.byVehicle.map((vehicle) => vehicle.totalCents / 100)).toEqual([549.51, 1648.53]);
  });

  it('are listed for every vehicle and the last twelve months, with what a kilometre costs', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T12:00:00') });
    const golf = await post('/api/vehicles', { make: 'VW', model: 'Golf', licensePlate: 'M-VG 245' });
    for (const [date, mileageKm, totalCents] of [['2025-12-05', 50_000, 6_000], ['2026-01-31', 51_000, 7_000], ['2026-02-01', 52_000, 9_000], ['2027-01-05', 53_000, 8_000]] as const) {
      await post(`/api/vehicles/${golf.id}/fuel`, { date, mileageKm, volumeMl: 40_000, totalCents });
    }
    const caddy = await post('/api/vehicles', { make: 'VW', model: 'Caddy' });
    const none = { serviceCents: 0, partsCents: 0, fixedCents: 0 };
    expect((await get<GarageCosts>('/api/costs')).byVehicle).toEqual([
      {
        vehicleId: golf.id, vehicleLabel: 'VW Golf', vehiclePlate: 'M-VG 245', ...none, fuelCents: 17_000, totalCents: 17_000,
        running: { from: '2025-12-05', to: '2027-01-05', distanceKm: 3_000, serviceCentsPerKm: 0, fixedCentsPerKm: 0, fuelCentsPerKm: 8 },
      },
      { vehicleId: caddy.id, vehicleLabel: 'VW Caddy', vehiclePlate: null, ...none, fuelCents: 0, totalCents: 0, running: null },
    ]);
  });
});
