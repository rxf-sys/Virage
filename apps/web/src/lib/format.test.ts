import { describe, expect, it } from 'vitest';
import { formatBytes, formatDate, kwToPs, parseInteger, vehicleTitle } from './format';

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

describe('parseInteger', () => {
  it('parses whole numbers with German separators', () => {
    expect(parseInteger('98.420')).toBe(98420);
    expect(parseInteger(' 15000 ')).toBe(15000);
    expect(parseInteger('')).toBeNull();
    expect(parseInteger('12,5')).toBeUndefined();
    expect(parseInteger('-3')).toBeUndefined();
  });
});
