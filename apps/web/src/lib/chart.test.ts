import { describe, expect, it } from 'vitest';
import { clampRange, formatDelta, formatSeconds, maxWithin, nearestIndex, paddedRange, scaleRange, valueAt } from './chart';

describe('clampRange', () => {
  it('keeps a range inside of the recording', () => {
    expect(clampRange([5, 12], 40)).toEqual([5, 12]);
    expect(clampRange([-3, 7], 40)).toEqual([0, 10]);
    expect(clampRange([35, 45], 40)).toEqual([30, 40]);
  });

  it('accepts a selection made from right to left', () => {
    expect(clampRange([12, 5], 40)).toEqual([5, 12]);
  });

  it('is null when everything is visible', () => {
    expect(clampRange([-2, 50], 40)).toBeNull();
    expect(clampRange([0, 40], 40)).toBeNull();
    expect(clampRange([0, 0.2], 0.5)).toBeNull();
  });

  it('does not get shorter than a second', () => {
    expect(clampRange([5, 5.1], 40)).toEqual([5, 6]);
  });
});

describe('scaleRange', () => {
  it('zooms around the middle or a given moment', () => {
    expect(scaleRange([0, 40], 0.5)).toEqual([10, 30]);
    expect(scaleRange([0, 40], 0.5, 0)).toEqual([0, 20]);
    expect(scaleRange([10, 20], 2, 20)).toEqual([0, 20]);
  });
});

describe('values at a moment', () => {
  const times = [0, 1, 2, 3, 10];
  const values = [5, 9, 7, 6, 20];

  it('finds the closest sample', () => {
    expect(nearestIndex(times, 1.4)).toBe(1);
    expect(nearestIndex(times, 99)).toBe(4);
    expect(nearestIndex([], 1)).toBe(-1);
  });

  it('has no value in a gap', () => {
    expect(valueAt(times, values, 1.9, [0, 10])).toBe(7);
    expect(valueAt(times, values, 6, [0, 10])).toBeUndefined();
    expect(valueAt([], [], 6, [0, 10])).toBeUndefined();
  });

  it('knows the maximum of the visible part', () => {
    expect(maxWithin(times, values, [0, 10])).toBe(20);
    expect(maxWithin(times, values, [1.5, 5])).toBe(7);
    expect(maxWithin(times, values, [4, 9])).toBeUndefined();
  });
});

describe('paddedRange', () => {
  it('adds headroom but does not go below zero for positive values', () => {
    expect(paddedRange(0, 100)).toEqual([0, 108]);
    expect(paddedRange(1000, 2000)).toEqual([920, 2080]);
    expect(paddedRange(-10, 10)[0]).toBeCloseTo(-11.6);
  });

  it('gives flat and empty series a band', () => {
    expect(paddedRange(5, 5)).toEqual([4, 6]);
    expect(paddedRange(null, null)).toEqual([0, 1]);
  });
});

describe('formats', () => {
  it('writes seconds and minutes', () => {
    expect(formatSeconds(42.53)).toBe('42,5 s');
    expect(formatSeconds(185)).toBe('3:05 min');
  });

  it('writes differences with their sign', () => {
    expect(formatDelta(1200.5)).toBe('+1.200,5');
    expect(formatDelta(-3)).toBe('−3');
    expect(formatDelta(0)).toBe('0');
  });
});
