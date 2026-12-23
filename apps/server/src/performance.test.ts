import { describe, expect, it } from 'vitest';
import { analysePerformance, detectDistanceRuns, detectRuns, findSpeedChannel } from './performance.js';

/** Speed samples every `dt` seconds from a list of values. */
const trace = (values: number[], dt = 0.5): [number[], number[]] => [values.map((_, i) => i * dt), values];

describe('findSpeedChannel', () => {
  it('prefers a km/h channel named like speed', () => {
    expect(
      findSpeedChannel([
        { id: 'a', name: 'Drehzahl', unit: '/min' },
        { id: 'b', name: 'Sollwert', unit: 'km/h' },
        { id: 'c', name: 'Fahrzeuggeschwindigkeit', unit: 'km/h' },
      ]),
    ).toBe('c');
    expect(findSpeedChannel([{ id: 'a', name: 'Drehzahl', unit: '/min' }])).toBeNull();
  });
});

describe('detectRuns', () => {
  it('times a standing start from the rollout speed with interpolation', () => {
    // 0 → 2 km/h between 0.5 s and 1.0 s: 1 km/h is crossed at 0.75 s; 100 km/h at 5.0 s.
    const [t, v] = trace([0, 0, 2, 20, 40, 55, 52, 70, 85, 95, 100, 110]);
    expect(detectRuns(t, v, 0, 100)).toEqual([{ seconds: 4.25, startT: 0.75, endKmh: 100, maxGapS: 0.5 }]);
  });

  it('drops runs interrupted by braking and finds the next one', () => {
    const [t, v] = trace([90, 105, 140, 120, 90, 95, 110, 150, 190, 205]);
    const runs = detectRuns(t, v, 100, 200);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ startT: 2.67 });
  });

  it('returns nothing when the target speed is never reached', () => {
    const [t, v] = trace([0, 20, 50, 80, 90]);
    expect(detectRuns(t, v, 0, 100)).toEqual([]);
  });
});

describe('detectDistanceRuns', () => {
  it('times a quarter mile with constant acceleration', () => {
    // 5 m/s² without the first km/h: s = v0·t + 2.5·t² with v0 = 1/3.6 m/s.
    const [t, v] = trace(Array.from({ length: 40 }, (_, i) => i * 0.5 * 5 * 3.6));
    const [run, ...others] = detectDistanceRuns(t, v, 402.336);
    const v0 = 1 / 3.6;
    const expected = (-v0 + Math.sqrt(v0 * v0 + 2 * 5 * 402.336)) / 5;
    expect(others).toEqual([]);
    expect(run!.seconds).toBeCloseTo(expected, 1);
    expect(run!.endKmh).toBeCloseTo((v0 + 5 * expected) * 3.6, 0);
  });

  it('needs the whole distance without braking', () => {
    const [t, v] = trace([0, 50, 100, 120, 60, 0, 0, 40, 80]);
    expect(detectDistanceRuns(t, v, 402.336)).toEqual([]);
  });

  it('covers the distance at an even speed', () => {
    const [t, v] = trace([0, 36, 36, 36, 36, 36, 36], 1);
    // From 1 km/h at 1/36 s to 36 km/h at 1 s, then 10 m per second.
    const reached = ((1 + 36) / 2 / 3.6) * (1 - 1 / 36);
    expect(detectDistanceRuns(t, v, 30)[0]).toMatchObject({ endKmh: 36, startT: 0.03, seconds: Number((1 + (30 - reached) / 10 - 1 / 36).toFixed(2)) });
  });
});

describe('analysePerformance', () => {
  it('measures every segment on the speed channel, fastest first', () => {
    const [t, v] = trace([0, 10, 40, 70, 100, 130, 160, 200, 150, 100, 60, 0, 0, 30, 60, 90, 110]);
    const runs = analysePerformance([{ id: 's', name: 'Geschwindigkeit', unit: 'km/h' }], { s: [t, v] });
    expect(runs.map((r) => r.segment)).toEqual(['0-100', '0-100', '80-120', '100-200']);
    expect(runs[0]!.seconds).toBeLessThanOrEqual(runs[1]!.seconds);
  });
});
