import { describe, expect, it } from 'vitest';
import { formatCentsPerKm, formatConsumption, formatLitres, formatPricePerLitre, parseLitres } from './fuel';

describe('fuel formatting', () => {
  it('formats litres, consumption and prices', () => {
    expect(formatLitres(45_200)).toBe('45,20 l');
    expect(formatConsumption(6.43)).toBe('6,4 l/100 km');
    expect(formatConsumption(null)).toBe('–');
    expect(formatCentsPerKm(11.38)).toBe('0,11 €/km');
    expect(formatPricePerLitre(179.9)).toBe('1,799 €/l');
  });

  it('parses litre input', () => {
    expect(parseLitres('45,2')).toBe(45_200);
    expect(parseLitres('45.237 l')).toBe(45_237);
    expect(parseLitres('')).toBeNull();
    expect(parseLitres('0')).toBeUndefined();
    expect(parseLitres('viel')).toBeUndefined();
  });
});
