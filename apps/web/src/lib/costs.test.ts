import { describe, expect, it } from 'vitest';
import { EMPTY_COSTS, makeMonths } from '../test/mockApi';
import { costBars, describeCostPerKm, totalSpending } from './costs';

const NOTHING = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };

describe('costBars', () => {
  const costs = {
    ...EMPTY_COSTS,
    byMonth: makeMonths('2027-01', { '2026-03': { serviceCents: 48_900, totalCents: 48_900 } }),
    byYear: [
      { ...NOTHING, year: 2026, serviceCents: 48_900, totalCents: 48_900 },
      { ...NOTHING, year: 2023, partsCents: 10_000, totalCents: 10_000 },
    ],
  };

  it('ends with the current month, also after the turn of the year', () => {
    const bars = costBars(costs, 'months');
    expect(bars.map((bar) => bar.label)).toEqual(['Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez', 'Jan']);
    expect(bars[1]).toMatchObject({ short: 'M', title: 'März 2026', serviceCents: 48_900, totalCents: 48_900 });
    expect(bars[11]).toMatchObject({ title: 'Januar 2027', ...NOTHING });
  });

  it('shows the years from the first one to the current one without a gap', () => {
    expect(costBars(costs, 'years').map((bar) => [bar.label, bar.totalCents])).toEqual([
      ['2023', 10_000],
      ['2024', 0],
      ['2025', 0],
      ['2026', 48_900],
      ['2027', 0],
    ]);
    expect(costBars(costs, 'years').map((bar) => bar.short)).toEqual(['23', '24', '25', '26', '27']);
  });

  it('goes on to years that still lie ahead, because the sum counts them as well', () => {
    const ahead = { ...NOTHING, year: 2028, serviceCents: 30_000, totalCents: 30_000 };
    expect(costBars({ ...costs, byYear: [ahead, ...costs.byYear] }, 'years').map((bar) => bar.label)).toEqual(['2023', '2024', '2025', '2026', '2027', '2028']);
    expect(costBars({ ...costs, byYear: [ahead] }, 'years').map((bar) => bar.label)).toEqual(['2027', '2028']);
  });
});

it('adds up what was spent in all years', () => {
  const costs = { ...EMPTY_COSTS, totalServiceCents: 1, totalPartsCents: 2, totalFixedCents: 4, totalFuelCents: 8, totalCents: 15 };
  expect(totalSpending(costs)).toEqual({ serviceCents: 1, partsCents: 2, fixedCents: 4, fuelCents: 8, totalCents: 15 });
});

describe('describeCostPerKm', () => {
  const running = { from: '2025-01-01', to: '2026-12-26', distanceKm: 20_000, serviceCentsPerKm: 4, fixedCentsPerKm: 11.2, fuelCentsPerKm: 14.4 };

  it('counts fuel, service and fixed costs together', () => {
    expect(describeCostPerKm(running)).toBe('30 ct');
  });

  it('says nothing without the fuel, because it would look as if the car cost next to nothing', () => {
    expect(describeCostPerKm({ ...running, fuelCentsPerKm: null })).toBeNull();
    expect(describeCostPerKm(null)).toBeNull();
  });
});
