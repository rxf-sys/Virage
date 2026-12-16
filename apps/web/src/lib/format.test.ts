import { describe, expect, it } from 'vitest';
import { formatBytes, formatDate, kwToPs, vehicleTitle } from './format';

describe('format', () => {
  it('formats ISO dates as TT.MM.JJJJ', () => {
    expect(formatDate('2017-03-14')).toBe('14.03.2017');
    expect(formatDate(null)).toBe('–');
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
});
