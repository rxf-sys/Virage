import { describe, expect, it } from 'vitest';
import { domain, downsample, formatSeconds, nearestIndex, niceTicks } from './chart';

describe('downsample', () => {
  it('keeps short series unchanged', () => {
    expect(downsample([0, 1, 2], [5, 6, 7], 10)).toEqual([
      { t: 0, v: 5 },
      { t: 1, v: 6 },
      { t: 2, v: 7 },
    ]);
  });

  it('keeps the peaks of each bucket in time order', () => {
    const times = Array.from({ length: 100 }, (_, i) => i);
    const values = times.map((t) => (t === 37 ? 999 : t === 62 ? -5 : 1));
    const points = downsample(times, values, 10);
    expect(points.length).toBeLessThanOrEqual(20);
    expect(points).toContainEqual({ t: 37, v: 999 });
    expect(points).toContainEqual({ t: 62, v: -5 });
    expect(points.map((p) => p.t)).toEqual([...points.map((p) => p.t)].sort((a, b) => a - b));
  });
});

describe('nearestIndex', () => {
  it('finds the closest sample', () => {
    const times = [0, 0.5, 1, 2];
    expect(nearestIndex(times, -1)).toBe(0);
    expect(nearestIndex(times, 0.7)).toBe(1);
    expect(nearestIndex(times, 0.8)).toBe(2);
    expect(nearestIndex(times, 9)).toBe(3);
    expect(nearestIndex([], 1)).toBe(-1);
  });
});

describe('niceTicks and domain', () => {
  it('produces round ticks', () => {
    expect(niceTicks(0, 6000, 4)).toEqual([0, 2000, 4000, 6000]);
    expect(niceTicks(812, 5240, 4)).toEqual([2000, 4000]);
    expect(niceTicks(0.1, 0.9, 4)).toEqual([0.2, 0.4, 0.6, 0.8]);
    expect(niceTicks(5, 5)).toEqual([5]);
  });

  it('pads the domain and keeps positive data above zero', () => {
    expect(domain([[100, 200]])).toEqual([92, 208]);
    expect(domain([[0, 50]])[0]).toBe(0);
    expect(domain([[7, 7]])).toEqual([6, 8]);
    expect(domain([[]])).toEqual([0, 1]);
  });

  it('formats seconds', () => {
    expect(formatSeconds(42.46)).toBe('42,5 s');
    expect(formatSeconds(185)).toBe('3:05 min');
  });
});
