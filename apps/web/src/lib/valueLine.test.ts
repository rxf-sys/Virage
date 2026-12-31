import { describe, expect, it } from 'vitest';
import type { VehicleValue } from './types';
import { investedSteps, valuePoints } from './valueLine';

const estimate = (date: string, valueCents: number, source: string | null, investedCents = 0) => ({
  id: date, vehicleId: 'v1', date, valueCents, source, notes: null, investedCents, createdAt: '',
});

const value: VehicleValue = {
  purchasePriceCents: 2_500_000,
  purchaseDate: '2024-03-01',
  invested: { purchaseCents: 2_500_000, partsCents: 100_000, serviceCents: 50_000, totalCents: 2_650_000 },
  investedByDay: [
    { date: '2024-03-01', totalCents: 2_500_000 },
    { date: '2025-05-01', totalCents: 2_650_000 },
  ],
  estimates: [estimate('2025-01-01', 2_400_000, 'mobile.de', 2_500_000), estimate('2026-01-01', 2_200_000, null, 2_650_000)],
};

describe('valuePoints', () => {
  it('starts with the price the car was bought for', () => {
    expect(valuePoints(value)).toEqual([
      { date: '2024-03-01', valueCents: 2_500_000, source: 'Kaufpreis', investedCents: 2_500_000 },
      { date: '2025-01-01', valueCents: 2_400_000, source: 'mobile.de', investedCents: 2_500_000 },
      { date: '2026-01-01', valueCents: 2_200_000, source: null, investedCents: 2_650_000 },
    ]);
  });

  it('leaves out a price without a day or after the first estimate', () => {
    expect(valuePoints({ ...value, purchaseDate: null })).toHaveLength(2);
    expect(valuePoints({ ...value, purchasePriceCents: null })).toHaveLength(2);
    expect(valuePoints({ ...value, purchaseDate: '2025-06-01' })).toHaveLength(2);
  });
});

describe('investedSteps', () => {
  it('ends today with the present sum', () => {
    expect(investedSteps(value, '2026-12-31')).toEqual([
      { date: '2024-03-01', totalCents: 2_500_000 },
      { date: '2025-05-01', totalCents: 2_650_000 },
      { date: '2026-12-31', totalCents: 2_650_000 },
    ]);
  });

  it('ends with the last expense if that still lies ahead', () => {
    expect(investedSteps(value, '2025-01-01')).toEqual(value.investedByDay);
  });

  it('is empty as long as nothing was invested', () => {
    expect(investedSteps({ ...value, investedByDay: [] }, '2026-12-31')).toEqual([]);
  });
});
