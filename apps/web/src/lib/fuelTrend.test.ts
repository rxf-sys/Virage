import { describe, expect, it } from 'vitest';
import { makeVersion } from '../test/mockApi';
import { beforeAndAfter, fuelPoints, type FuelPoint, meanOf, trendOf } from './fuelTrend';
import type { FuelEntry, FuelLog } from './types';

const point = (date: string, distanceKm: number, litres: number, cents = litres * 180): FuelPoint => ({
  entryId: date, date, mileageKm: 0, station: null, distanceKm, volumeMl: litres * 1000, totalCents: cents, litresPer100Km: (litres / distanceKm) * 100,
});

describe('fuelPoints', () => {
  it('adds day, mileage and station of the fill that ends an interval, oldest first', () => {
    const entry = (id: string, date: string, mileageKm: number, station: string | null) => ({ id, date, mileageKm, station }) as FuelEntry;
    const log = {
      entries: [entry('c', '2026-03-01', 1900, 'Aral'), entry('b', '2026-02-01', 1000, null), entry('a', '2026-01-01', 400, null)],
      stats: {
        intervals: [
          { entryId: 'b', distanceKm: 600, volumeMl: 48_000, totalCents: 8000, litresPer100Km: 8 },
          { entryId: 'c', distanceKm: 900, volumeMl: 63_000, totalCents: 11_000, litresPer100Km: 7 },
        ],
      },
    } as FuelLog;
    expect(fuelPoints(log)).toEqual([
      { entryId: 'b', distanceKm: 600, volumeMl: 48_000, totalCents: 8000, litresPer100Km: 8, date: '2026-02-01', mileageKm: 1000, station: null },
      { entryId: 'c', distanceKm: 900, volumeMl: 63_000, totalCents: 11_000, litresPer100Km: 7, date: '2026-03-01', mileageKm: 1900, station: 'Aral' },
    ]);
  });
});

describe('meanOf', () => {
  // 40 l for 400 km and 30 l for 600 km are 70 l for 1,000 km, not the mean of 10 and 5.
  const points = [point('2026-01-01', 400, 40, 6000), point('2026-02-01', 600, 30, 8000)];

  it('weighs a long distance more than a short one', () => {
    expect(meanOf(points, 'consumption')).toBeCloseTo(7);
    expect(meanOf(points, 'cost')).toBeCloseTo(14);
  });

  it('counts the price per litre', () => expect(meanOf(points, 'price')).toBeCloseTo(2));
});

describe('trendOf', () => {
  it('evens out every value with the two before and after it', () => {
    const points = [10, 5, 5, 5, 5, 5, 10].map((use, i) => point(`2026-0${i + 1}-01`, 100, use));
    expect(trendOf(points, 'consumption').map((v) => Number(v.toFixed(2)))).toEqual([6.67, 6.25, 6, 5, 6, 6.25, 6.67]);
  });
});

describe('beforeAndAfter', () => {
  const months = (year: number, count: number, use: number) =>
    Array.from({ length: count }, (_, i) => point(`${year}-${String(i + 1).padStart(2, '0')}-15`, 100, use));
  const stock = makeVersion({ id: 'v1', number: 1, label: 'Serie', since: null });
  const tuned = makeVersion({ id: 'v2', number: 2, label: 'Stage 1', since: '2026-01-01' });

  it('splits the fills at the day of the last build', () => {
    const split = beforeAndAfter([...months(2025, 4, 8), ...months(2026, 3, 9)], [tuned, stock]);
    expect(split).toMatchObject({ since: '2026-01-01', before: { label: 'Serie' }, after: { label: 'Stage 1' } });
    expect(split!.before.points).toHaveLength(4);
    expect(split!.after.points).toHaveLength(3);
  });

  it('needs three fills on both sides', () => {
    expect(beforeAndAfter([...months(2025, 4, 8), ...months(2026, 2, 9)], [stock, tuned])).toBeNull();
    expect(beforeAndAfter(months(2025, 9, 8), [stock])).toBeNull();
    expect(beforeAndAfter([], [])).toBeNull();
  });

  it('compares the last two builds that were driven long enough', () => {
    const short = makeVersion({ id: 'v3', number: 3, label: 'Ansaugung', since: '2026-05-01' });
    const last = makeVersion({ id: 'v4', number: 4, label: 'Stage 2', since: '2026-07-01' });
    const split = beforeAndAfter([...months(2025, 3, 8), ...months(2026, 12, 9)], [last, short, tuned, stock]);
    // Two fills in May and June are not enough for "Ansaugung".
    expect(split).toMatchObject({ since: '2026-07-01', before: { label: 'Stage 1' }, after: { label: 'Stage 2' } });
    expect(split!.before.points).toHaveLength(4);
  });

  it('knows no name for the time before the first version', () => {
    const split = beforeAndAfter([...months(2025, 3, 8), ...months(2026, 3, 9)], [tuned]);
    expect(split).toMatchObject({ before: { label: 'Vorher' }, after: { label: 'Stage 1' } });
  });
});
