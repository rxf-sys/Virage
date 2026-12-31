import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, formatDate, formatDateTime, formatKm, formatMonth, kwToPs, parseInteger, vehicleName, vehicleTitle } from './format';

afterEach(() => vi.unstubAllEnvs());

describe('format', () => {
  it('formats ISO dates as TT.MM.JJJJ', () => {
    expect(formatDate('2017-03-14')).toBe('14.03.2017');
    expect(formatDate(null)).toBe('–');
  });

  it('shows timestamps of the server in the time of the user', () => {
    vi.stubEnv('TZ', 'Europe/Berlin');
    expect(formatDate('2026-12-31T23:30:00.000Z')).toBe('01.01.2027');
    expect(formatDateTime('2026-07-04T10:05:00.000Z')).toBe('04.07.2026 12:05');
    expect(formatDateTime('2026-07-04T10:05:00')).toBe('04.07.2026 10:05');
  });

  it('names month and year of a day', () => {
    expect(formatMonth('2027-10-01')).toBe('Oktober 2027');
    expect(formatMonth('2027-03-31')).toBe('März 2027');
  });

  it('keeps a mileage and its unit on one line', () => {
    expect(formatKm(71_600)).toBe('71.600\u00a0km');
  });

  it('converts kW to PS', () => {
    expect(kwToPs(169)).toBe(230);
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
  });

  it('joins make, model and variant', () => {
    expect(vehicleTitle({ make: 'VW', model: 'Golf', variant: null })).toBe('VW Golf');
  });

  it('has a short name without the make for where the owner knows it', () => {
    expect(vehicleName({ model: 'Golf VII', variant: 'GTI' })).toBe('Golf VII GTI');
    expect(vehicleName({ model: 'Golf VII', variant: null })).toBe('Golf VII');
  });
});

describe('parseInteger', () => {
  it('parses whole numbers with German separators', () => {
    expect(parseInteger('98.420')).toBe(98420);
    expect(parseInteger(' 15000 ')).toBe(15000);
    expect(parseInteger('')).toBeNull();
    expect(parseInteger('12,5')).toBeUndefined();
    expect(parseInteger('-3')).toBeUndefined();
  });
});
