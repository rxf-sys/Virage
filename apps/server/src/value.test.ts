import { describe, expect, it } from 'vitest';
import { investedUntil, investmentSteps } from './value.js';

const input = {
  purchasePriceCents: 2_500_000,
  purchaseDate: '2024-03-01',
  parts: [
    { status: 'installed', priceCents: 189_000, quantity: 1, installedAt: '2025-05-01', createdAt: '2025-04-01T10:00:00Z' },
    { status: 'ordered', priceCents: 10_000, quantity: 4, installedAt: null, createdAt: '2026-11-01T10:00:00Z' },
    { status: 'planned', priceCents: 99_900, quantity: 1, installedAt: null, createdAt: '2025-01-01T10:00:00Z' },
  ],
  service: [
    { date: '2025-02-01', costCents: 14_900 },
    { date: '2026-02-01', costCents: null },
  ],
};

describe('investedUntil', () => {
  it('sums purchase, ordered and installed parts and service', () => {
    expect(investedUntil(input)).toEqual({ purchaseCents: 2_500_000, partsCents: 229_000, serviceCents: 14_900, totalCents: 2_743_900 });
  });

  it('counts only what was spent until a date', () => {
    expect(investedUntil(input, '2025-06-30')).toEqual({ purchaseCents: 2_500_000, partsCents: 189_000, serviceCents: 14_900, totalCents: 2_703_900 });
    expect(investedUntil(input, '2024-01-01').totalCents).toBe(0);
  });

  it('counts a purchase price without date from the start', () => {
    expect(investedUntil({ ...input, purchaseDate: null }, '2020-01-01').purchaseCents).toBe(2_500_000);
  });
});

describe('investmentSteps', () => {
  it('adds up what was spent, day by day', () => {
    expect(investmentSteps(input)).toEqual([
      { date: '2024-03-01', totalCents: 2_500_000 },
      { date: '2025-02-01', totalCents: 2_514_900 },
      { date: '2025-05-01', totalCents: 2_703_900 },
      { date: '2026-11-01', totalCents: 2_743_900 },
    ]);
    expect(investmentSteps(input).at(-1)!.totalCents).toBe(investedUntil(input).totalCents);
  });

  it('puts what was spent on one day into one step', () => {
    const service = [
      { date: '2024-03-01', costCents: 100 },
      { date: '2024-03-01', costCents: 50 },
    ];
    expect(investmentSteps({ ...input, parts: [], service })).toEqual([{ date: '2024-03-01', totalCents: 2_500_150 }]);
  });

  it('contains a purchase price without a date in every step', () => {
    const undated = { purchasePriceCents: 1_000, purchaseDate: null, parts: [], service: [{ date: '2025-02-01', costCents: 10 }] };
    expect(investmentSteps(undated)).toEqual([{ date: '2025-02-01', totalCents: 1_010 }]);
    expect(investmentSteps({ ...undated, service: [] })).toEqual([]);
  });
});
