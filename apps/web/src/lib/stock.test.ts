import { describe, expect, it } from 'vitest';
import { amountInput, formatAmount, isLow, parseAmount } from './stock';

describe('amounts in stock', () => {
  it('reads and writes them', () => {
    expect(parseAmount('4,5', 'litre')).toBe(4500);
    expect(parseAmount(' 0.125 ', 'kilogram')).toBe(125);
    expect(parseAmount('3', 'piece')).toBe(3000);
    expect(parseAmount('', 'piece')).toBeNull();
    for (const wrong of ['-1', 'viel', '1,2345']) expect(parseAmount(wrong, 'litre')).toBeUndefined();
    expect(parseAmount('1,5', 'piece')).toBeUndefined();
    expect(formatAmount(4500, 'litre')).toBe('4,5 l');
    expect(amountInput(4500)).toBe('4,5');
    expect(amountInput(null)).toBe('');
  });

  it('knows what runs low', () => {
    expect(isLow({ amountMilli: 999, minAmountMilli: 1000 })).toBe(true);
    expect(isLow({ amountMilli: 1000, minAmountMilli: 1000 })).toBe(false);
    expect(isLow({ amountMilli: 0, minAmountMilli: null })).toBe(false);
  });
});
