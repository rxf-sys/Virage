import { describe, expect, it } from 'vitest';
import { arrange } from './lineup';

const GOLF = 4268;
const lineup = (count: number, width: number) => arrange(Array.from({ length: count }, () => GOLF), width);

describe('arrange', () => {
  it('never draws a car larger than in full size of the garage', () => {
    expect(lineup(1, 1200)).toEqual({ perRow: 1, scale: 0.118 });
    expect(lineup(2, 1200)).toEqual({ perRow: 2, scale: 0.118 });
  });

  it('fits the cars of a row into the width, with the distances between them', () => {
    const { perRow, scale } = lineup(3, 1100);
    expect(perRow).toBe(3);
    expect(3 * GOLF * scale + 2 * 32).toBeCloseTo(1100);
  });

  it.each([
    [4, 1200, 4],
    [5, 1200, 3],
    [6, 1200, 3],
    [8, 1200, 4],
    [9, 1200, 3],
    [3, 520, 2],
    [2, 520, 2],
    [2, 400, 1],
  ])('puts %i cars on %i px in rows of %i', (count, width, perRow) => {
    expect(lineup(count, width).perRow).toBe(perRow);
  });

  it('goes by the widest row', () => {
    const { scale } = arrange([GOLF, GOLF, GOLF, 5280, 5280], 1200);
    expect(scale).toBeCloseTo((1200 - 2 * 32) / (3 * GOLF));
    expect(arrange([GOLF, GOLF, 5280, GOLF, GOLF], 1200).scale).toBeCloseTo((1200 - 2 * 32) / (2 * GOLF + 5280));
  });

  it('still shows a single car where there is hardly any room', () => {
    expect(lineup(2, 200)).toEqual({ perRow: 1, scale: 200 / GOLF });
  });
});

describe('arrange for a row that scrolls', () => {
  const scrolling = (lengths: number[], width: number) => arrange(lengths, width, true);

  it('keeps all cars in one row and shows where the next one begins', () => {
    const { perRow, scale } = scrolling([GOLF, GOLF, GOLF], 357);
    expect(perRow).toBe(3);
    expect(GOLF * scale + 32).toBeLessThan(357);
    expect(GOLF * scale).toBeGreaterThan(290);
  });

  it('shows the longest car whole on a narrow phone', () => {
    const { scale } = scrolling([GOLF, 5280], 284);
    expect(5280 * scale + 32).toBeLessThanOrEqual(284);
  });

  it('uses the whole width where all cars fit', () => {
    expect(GOLF * scrolling([GOLF], 357).scale).toBeCloseTo(357);
    expect(2 * GOLF * scrolling([GOLF, GOLF], 732).scale + 32).toBeCloseTo(732);
  });
});
