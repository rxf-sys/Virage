import { describe, expect, it } from 'vitest';
import { centsToInput, formatEstimateDelta, formatEuro, formatEuroDelta, parseEuro } from './money';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

describe('money', () => {
  it('formats cents in German notation', () => {
    expect(nbsp(formatEuro(129_990))).toBe('1.299,90 €');
    expect(nbsp(formatEuroDelta(5_000))).toBe('+50,00 €');
    expect(nbsp(formatEuroDelta(-5_000))).toBe('−50,00 €');
    expect(nbsp(formatEuroDelta(0))).toBe('±0,00 €');
    expect(nbsp(formatEstimateDelta(-578_680))).toBe('−5.787 €');
    expect(nbsp(formatEstimateDelta(-20))).toBe('±0 €');
  });

  it.each([
    ['1.299,90', 129_990],
    ['1299,9', 129_990],
    ['1299.90', 129_990],
    ['1.299', 129_900],
    ['45 €', 4_500],
    [' 0,5 ', 50],
  ])('parses %s', (input, cents) => {
    expect(parseEuro(input)).toBe(cents);
  });

  it('returns null for blank and undefined for invalid input', () => {
    expect(parseEuro('  ')).toBeNull();
    expect(parseEuro('abc')).toBeUndefined();
    expect(parseEuro('-5')).toBeUndefined();
    expect(parseEuro('1,234')).toBeUndefined();
  });

  it('turns cents into an input value', () => {
    expect(centsToInput(129_990)).toBe('1299,90');
    expect(centsToInput(null)).toBe('');
  });
});
