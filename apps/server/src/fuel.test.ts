import { describe, expect, it } from 'vitest';
import { computeFuelStats } from './fuel.js';

const fill = (id: string, mileageKm: number, volumeMl: number, totalCents: number, fullTank = true, date = '2026-12-01') => ({
  id,
  date,
  mileageKm,
  volumeMl,
  totalCents,
  fullTank,
});

describe('computeFuelStats', () => {
  it('returns empty stats without fills', () => {
    expect(computeFuelStats([])).toEqual({
      entryCount: 0,
      totalVolumeMl: 0,
      totalCents: 0,
      distanceKm: 0,
      avgLitresPer100Km: null,
      centsPerKm: null,
      avgCentsPerLitre: null,
      intervals: [],
    });
  });

  it('needs two full fills for consumption', () => {
    const stats = computeFuelStats([fill('a', 10_000, 40_000, 7_000)]);
    expect(stats.avgLitresPer100Km).toBeNull();
    expect(stats.centsPerKm).toBeNull();
    expect(stats.avgCentsPerLitre).toBe(175);
  });

  it('measures between full fills and adds partial fills to the next interval', () => {
    const stats = computeFuelStats([
      fill('c', 11_000, 30_000, 5_400),
      fill('a', 10_000, 40_000, 7_000),
      fill('b', 10_400, 20_000, 3_600, false),
      fill('d', 11_500, 42_000, 7_350),
    ]);
    expect(stats.intervals).toEqual([
      { entryId: 'c', distanceKm: 1000, volumeMl: 50_000, totalCents: 9_000, litresPer100Km: 5 },
      { entryId: 'd', distanceKm: 500, volumeMl: 42_000, totalCents: 7_350, litresPer100Km: 8.4 },
    ]);
    expect(stats.avgLitresPer100Km).toBe(6.13);
    expect(stats.distanceKm).toBe(1500);
    // The first fill is excluded from cost per km: (3.600 + 5.400 + 7.350) / 1.500 km
    expect(stats.centsPerKm).toBe(10.9);
    expect(stats.totalCents).toBe(23_350);
  });

  it('ignores partial fills before the first full fill and restart at a repeated odometer reading', () => {
    const stats = computeFuelStats([
      fill('p', 9_800, 10_000, 1_800, false),
      fill('a', 10_000, 40_000, 7_000),
      fill('a2', 10_000, 1_000, 180, true, '2026-12-02'),
      fill('b', 10_600, 36_000, 6_300),
    ]);
    expect(stats.intervals).toEqual([{ entryId: 'b', distanceKm: 600, volumeMl: 36_000, totalCents: 6_300, litresPer100Km: 6 }]);
  });
});
