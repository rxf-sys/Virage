import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addDays, dayOf, localIso, todayIso } from './dates.js';

beforeEach(() => {
  vi.stubEnv('TZ', 'Europe/Berlin');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const at = (moment: string) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(moment) });

it.each([
  ['half past midnight in winter', '2026-12-28T23:30:00Z', '2026-12-29'],
  ['a quarter past midnight in summer', '2026-06-30T22:15:00Z', '2026-07-01'],
  ['a minute before midnight', '2026-12-29T22:59:00Z', '2026-12-29'],
])('knows the date of the user at %s', (_when, moment, day) => {
  at(moment);
  expect(todayIso()).toBe(day);
});

it('writes a moment as the clock on the wall shows it', () => {
  expect(localIso(new Date('2026-12-28T23:05:09Z'))).toBe('2026-12-29T00:05:09');
});

it('reads the day of a timestamp where the user is, and leaves days and local times alone', () => {
  expect(dayOf('2026-12-31T23:30:00.000Z')).toBe('2027-01-01');
  expect(dayOf('2026-12-31')).toBe('2026-12-31');
  expect(dayOf('2026-12-31T23:30:00')).toBe('2026-12-31');
});

it.each([
  ['2026-12-31', 1, '2027-01-01'],
  ['2027-03-27', 2, '2027-03-29'],
  ['2028-03-01', -1, '2028-02-29'],
  ['2026-12-31T23:30:00', 0, '2026-12-31'],
])('counts days from %s on, also when the clocks change (%i)', (day, days, expected) => {
  expect(addDays(day, days)).toBe(expected);
});
