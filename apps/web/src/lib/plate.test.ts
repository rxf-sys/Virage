import { describe, expect, it } from 'vitest';
import { makeReminder } from '../test/mockApi';
import { nextInspection, sealColor, splitPlate } from './plate';

describe('splitPlate', () => {
  it.each([
    ['M-VG 245', ['M', 'VG 245']],
    ['XX-VG 123', ['XX', 'VG 123']],
    ['M VG 245', ['M', 'VG 245']],
    ['HH-A1', ['HH', 'A 1']],
    ['M-VG245E', ['M', 'VG 245E']],
    ['LÖ-AB 12H', ['LÖ', 'AB 12H']],
  ])('puts the seal of %s behind the district', (plate, parts) => {
    expect(splitPlate(plate)).toEqual(parts);
  });

  it('leaves plates of other countries and special ones as they are', () => {
    expect(splitPlate('W 12345 X')).toEqual(['W 12345 X']);
    expect(splitPlate('1-ABC-234')).toEqual(['1-ABC-234']);
    expect(splitPlate('Y-123 456')).toEqual(['Y-123 456']);
  });
});

describe('sealColor', () => {
  it('repeats itself every six years, starting with blue in 2026', () => {
    const colors = [2026, 2027, 2028, 2029, 2030, 2031].map(sealColor);
    expect(new Set(colors).size).toBe(6);
    expect(sealColor(2032)).toBe(colors[0]);
    expect(sealColor(2025)).toBe(colors[5]);
  });
});

describe('nextInspection', () => {
  const hu = (vehicleId: string, nextDate: string | null, status: 'ok' | 'done' = 'ok') =>
    makeReminder({ vehicleId, type: 'hu', due: { status, nextDate, nextKm: null, daysLeft: null, kmLeft: null } });

  it('is the earliest one that is still to come for this vehicle', () => {
    const reminders = [hu('v1', '2028-04-30'), hu('v2', '2026-01-31'), hu('v1', '2030-04-30'), hu('v1', '2026-04-30', 'done')];
    expect(nextInspection(reminders, 'v1')).toBe('2028-04-30');
    expect(nextInspection(reminders, 'v2')).toBe('2026-01-31');
  });

  it('is unknown without a reminder of that kind or without a date', () => {
    expect(nextInspection([makeReminder({ type: 'oil' })], 'v1')).toBeUndefined();
    expect(nextInspection([hu('v1', null)], 'v1')).toBeUndefined();
    expect(nextInspection([], 'v1')).toBeUndefined();
  });
});
