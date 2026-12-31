import { describe, expect, it } from 'vitest';
import { expectedDate, kmPerMonth, mileageAt, plausibleReadings } from './mileage.js';

const read = (date: string, mileageKm: number) => ({ date, mileageKm });

describe('plausibleReadings', () => {
  it('sorts by date and keeps what an odometer can have shown', () => {
    const readings = [read('2026-03-01', 72_000), read('2025-01-01', 60_000), read('2025-06-01', 66_000)];
    expect(plausibleReadings(readings, 72_000)).toEqual([read('2025-01-01', 60_000), read('2025-06-01', 66_000), read('2026-03-01', 72_000)]);
  });

  it('leaves out single wrong readings, whether they are too high or too low', () => {
    const good = [read('2025-01-01', 60_000), read('2025-06-01', 66_000), read('2025-12-01', 70_000), read('2026-03-01', 72_000)];
    expect(plausibleReadings([...good, read('2025-07-01', 606_000)], 72_000)).toEqual(good);
    expect(plausibleReadings([...good, read('2025-07-01', 71_500)], 72_000)).toEqual(good);
    expect(plausibleReadings([...good, read('2025-07-01', 6_600)], 72_000)).toEqual(good);
  });

  it('allows a car to stand still', () => {
    const readings = [read('2025-01-01', 60_000), read('2025-01-01', 60_000), read('2025-04-01', 60_000)];
    expect(plausibleReadings(readings, 60_000)).toEqual([read('2025-01-01', 60_000), read('2025-04-01', 60_000)]);
  });

  it('has nothing to go by without readings', () => {
    expect(plausibleReadings([], null)).toEqual([]);
  });
});

describe('mileageAt', () => {
  const readings = [read('2025-01-01', 60_000), read('2025-01-11', 61_000), read('2025-02-10', 64_000)];

  it('is known on the day of a reading and in proportion to the time between two', () => {
    expect(mileageAt(readings, '2025-01-11')).toBe(61_000);
    expect(mileageAt(readings, '2025-01-06')).toBe(60_500);
    expect(mileageAt(readings, '2025-01-26')).toBe(62_500);
  });

  it('stays at the last reading', () => {
    expect(mileageAt(readings, '2026-01-01')).toBe(64_000);
  });

  it('goes back at the average pace before the first reading, but not below zero', () => {
    expect(mileageAt(readings, '2024-12-22')).toBe(59_000);
    expect(mileageAt([read('2025-01-01', 500), read('2025-01-11', 1_500)], '2024-12-01')).toBe(0);
  });

  it('is unknown before a single reading', () => {
    expect(mileageAt([read('2025-01-01', 60_000)], '2024-12-01')).toBeNull();
    expect(mileageAt([read('2025-01-01', 60_000)], '2025-03-01')).toBe(60_000);
    expect(mileageAt([], '2025-03-01')).toBeNull();
  });
});

describe('kmPerMonth', () => {
  it('counts the twelve months before the last reading', () => {
    // 5,000 km in 2024, 10,000 km in 2025.
    const readings = [read('2024-01-01', 50_000), read('2025-01-01', 55_000), read('2026-01-01', 65_000)];
    expect(kmPerMonth(readings, '2026-02-01')).toBe(834);
  });

  it('starts between two readings if none is on the day', () => {
    const readings = [read('2024-07-01', 50_000), read('2026-07-01', 62_000)];
    expect(kmPerMonth(readings, '2026-07-01')).toBe(500);
  });

  it('is unknown with too few or too old readings and for a car that stands', () => {
    expect(kmPerMonth([], '2026-07-01')).toBeNull();
    expect(kmPerMonth([read('2026-06-01', 50_000)], '2026-07-01')).toBeNull();
    expect(kmPerMonth([read('2026-06-10', 50_000), read('2026-07-01', 51_000)], '2026-07-01')).toBeNull();
    expect(kmPerMonth([read('2024-01-01', 50_000), read('2025-01-01', 60_000)], '2026-07-01')).toBeNull();
    expect(kmPerMonth([read('2026-01-01', 50_000), read('2026-07-01', 50_000)], '2026-07-01')).toBeNull();
  });
});

describe('expectedDate', () => {
  const readings = [read('2026-01-01', 50_000), read('2026-07-01', 56_000)];

  it('counts on from the last reading at the pace of the last twelve months', () => {
    // 6,000 km in 181 days, so 2,980 km take 90 days more.
    expect(expectedDate(58_980, readings, '2026-07-15')).toBe('2026-09-29');
  });

  it('is today if the reading should have been reached meanwhile', () => {
    expect(expectedDate(56_100, readings, '2026-08-20')).toBe('2026-08-20');
  });

  it('is unknown without a pace, and past once the reading is reached', () => {
    expect(expectedDate(59_000, readings.slice(1), '2026-07-15')).toBeNull();
    expect(expectedDate(56_000, readings, '2026-07-15')).toBeNull();
    expect(expectedDate(55_000, readings, '2026-07-15')).toBeNull();
  });
});
