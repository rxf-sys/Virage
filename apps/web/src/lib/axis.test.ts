import { describe, expect, it } from 'vitest';
import { dateTicks, tickLabels, ticksBetween } from './axis';

describe('ticksBetween', () => {
  it('goes in a few round steps to the first number that holds the largest value', () => {
    expect(ticksBetween(0, 686)).toEqual([0, 200, 400, 600, 800]);
    expect(ticksBetween(0, 800)).toEqual([0, 200, 400, 600, 800]);
    expect(ticksBetween(0, 2262)).toEqual([0, 1000, 2000, 3000]);
    expect(ticksBetween(0, 35_262)).toEqual([0, 10_000, 20_000, 30_000, 40_000]);
  });

  it('starts at the round number below the smallest value', () => {
    expect(ticksBetween(7.1, 9.4)).toEqual([7, 8, 9, 10]);
    expect(ticksBetween(1.61, 1.89)).toEqual([1.6, 1.7, 1.8, 1.9]);
  });

  it('leaves room around a single value', () => {
    expect(ticksBetween(6.5, 6.5)).toEqual([6, 6.25, 6.5, 6.75, 7]);
    expect(ticksBetween(0, 0)).toEqual([0, 0.2, 0.4, 0.6]);
  });
});

describe('tickLabels', () => {
  it('writes all numbers with the decimals that one of them needs', () => {
    expect(tickLabels([0, 1000, 2000])).toEqual(['0', '1.000', '2.000']);
    expect(tickLabels([1.5, 1.75, 2])).toEqual(['1,50', '1,75', '2,00']);
    expect(tickLabels(ticksBetween(0.1, 0.4))).toEqual(['0,1', '0,2', '0,3', '0,4']);
  });
});

describe('dateTicks', () => {
  const labels = (from: string, to: string, limit = 8) => dateTicks(from, to, limit).map(({ label }) => label);

  it('marks the start of every year', () => {
    expect(dateTicks('2022-06-18', '2024-12-31', 8)).toEqual([
      { date: '2023-01-01', label: '2023' },
      { date: '2024-01-01', label: '2024' },
    ]);
    expect(labels('2023-01-01', '2024-12-31')).toEqual(['2023', '2024']);
  });

  it('marks months as long as there are not two years', () => {
    expect(labels('2025-10-15', '2026-03-10')).toEqual(['Nov', 'Dez', '2026', 'Feb', 'Mär']);
    expect(labels('2026-05-02', '2026-05-30')).toEqual([]);
  });

  it('leaves some out if there is too little room', () => {
    expect(labels('2005-06-01', '2026-12-31', 5)).toEqual(['2010', '2015', '2020', '2025']);
    expect(labels('2025-02-10', '2026-02-10', 5)).toEqual(['Apr', 'Jul', 'Okt', '2026']);
  });
});
