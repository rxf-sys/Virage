import { describe, expect, it } from 'vitest';
import { computeRunningCosts, paymentDates } from './fixedCosts.js';

const cost = (patch = {}) => ({ amountCents: 36_525, intervalMonths: 12, startsOn: '2025-01-01', endsOn: null as string | null, ...patch });

describe('paymentDates', () => {
  it('keeps the day of the start and stops at the end or today', () => {
    expect(paymentDates(cost({ intervalMonths: 1, startsOn: '2026-01-31' }), '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(paymentDates(cost({ intervalMonths: 3, startsOn: '2026-01-01', endsOn: '2026-06-30' }), '2026-12-31')).toEqual(['2026-01-01', '2026-04-01']);
    expect(paymentDates(cost({ startsOn: '2027-01-01' }), '2026-12-31')).toEqual([]);
  });
});

describe('computeRunningCosts', () => {
  const fill = (date: string, mileageKm: number, totalCents: number) => ({
    id: date, vehicleId: 'v1', date, mileageKm, totalCents, volumeMl: 40_000, fullTank: true, station: null, notes: null, createdAt: '', updatedAt: '',
  });
  const fuel = [fill('2026-01-01', 10_000, 8_000), fill('2026-02-10', 11_000, 7_000), fill('2026-04-11', 12_000, 9_000)];
  const service = [
    { date: '2025-12-01', mileageKm: null, costCents: 50_000 },
    { date: '2026-03-01', mileageKm: 11_500, costCents: 20_000 },
  ];

  it('adds up fuel, service and the share of the fixed costs between two readings', () => {
    // 100 days at 1 € a day; the first fill was burned before.
    expect(computeRunningCosts(fuel, service, [cost()])).toEqual({
      from: '2026-01-01', to: '2026-04-11', distanceKm: 2_000, fuelCentsPerKm: 8, serviceCentsPerKm: 10, fixedCentsPerKm: 5,
    });
  });

  it('only counts the days a contract runs', () => {
    expect(computeRunningCosts(fuel, [], [cost({ startsOn: '2026-04-01' }), cost({ endsOn: '2026-01-21' })])?.fixedCentsPerKm).toBe(0.5 + 1);
  });

  it('takes the fuel over the distance of the fuel log, which may start later than the service book', () => {
    const early = { date: '2025-01-01', mileageKm: 2_000, costCents: 9_000 };
    expect(computeRunningCosts(fuel, [early], [])).toMatchObject({ distanceKm: 10_000, fuelCentsPerKm: 8, serviceCentsPerKm: 0 });
    expect(computeRunningCosts([], [early, ...service], [])).toMatchObject({ distanceKm: 9_500, fuelCentsPerKm: null });
  });

  it('needs a distance over at least a month', () => {
    expect(computeRunningCosts([], [], [cost()])).toBeNull();
    expect(computeRunningCosts([fuel[0]!, { ...fuel[1]!, date: '2026-01-20' }], [], [])).toBeNull();
    expect(computeRunningCosts([fuel[0]!, { ...fuel[2]!, mileageKm: 10_000 }], [], [])).toBeNull();
  });
});
