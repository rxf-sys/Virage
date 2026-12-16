import { describe, expect, it } from 'vitest';
import { analysePerformance, detectRuns, findSpeedChannel } from './performance.js';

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
    expect(detectRuns(t, v, 0, 100)).toEqual([{ from: 0, to: 100, seconds: 4.25, startT: 0.75, maxGapS: 0.5 }]);
  });

  it('drops runs interrupted by braking and finds the next one', () => {
    const [t, v] = trace([90, 105, 140, 120, 90, 95, 110, 150, 190, 205]);
    const runs = detectRuns(t, v, 100, 200);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ from: 100, startT: 2.67 });
  });

  it('returns nothing when the target speed is never reached', () => {
    const [t, v] = trace([0, 20, 50, 80, 90]);
    expect(detectRuns(t, v, 0, 100)).toEqual([]);
  });
});

describe('analysePerformance', () => {
  it('measures every segment on the speed channel, fastest first', () => {
    const [t, v] = trace([0, 10, 40, 70, 100, 130, 160, 200, 150, 100, 60, 0, 0, 30, 60, 90, 110]);
    const runs = analysePerformance([{ id: 's', name: 'Geschwindigkeit', unit: 'km/h' }], { s: [t, v] });
    expect(runs.map((r) => `${r.from}-${r.to}`)).toEqual(['0-100', '0-100', '100-200']);
    expect(runs[0]!.seconds).toBeLessThanOrEqual(runs[1]!.seconds);
  });
});
