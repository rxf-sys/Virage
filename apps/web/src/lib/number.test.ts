import { describe, expect, it } from 'vitest';
import { numberInput, parseNumber } from './number';

describe('parseNumber', () => {
  it('reads German numbers', () => {
    expect(['6500', '6.500', '-0,3', '1.234,5', ' 12 '].map(parseNumber)).toEqual([6500, 6500, -0.3, 1234.5, 12]);
    expect(parseNumber('')).toBeNull();
    for (const text of ['1.5', 'x', '1,2,3', '--1', ',5']) expect(parseNumber(text), text).toBeUndefined();
  });

  it('writes what it reads', () => {
    expect(parseNumber(numberInput(-1234.5))).toBe(-1234.5);
    expect(numberInput(null)).toBe('');
  });
});
