import type { LogChannel } from './vcds.js';

/** Speed bands that are measured in every log. */
export const PERFORMANCE_SEGMENTS: [number, number][] = [
  [0, 100],
  [100, 200],
];

/** A standing start counts from this speed, so the time does not depend on how long the car stood still. */
const ROLLOUT_KMH = 1;
/** A drop of more than this below the run's best speed ends the run (gear change dips are smaller). */
const MAX_DIP_KMH = 3;

export interface PerformanceRun {
  from: number;
  to: number;
  seconds: number;
  /** Log time where the run starts. */
  startT: number;
  /** Largest gap between samples during the run; large gaps make the time less precise. */
  maxGapS: number;
}

/** The vehicle speed channel: unit km/h, preferring a name that says speed. */
export function findSpeedChannel(channels: Pick<LogChannel, 'id' | 'name' | 'unit'>[]): string | null {
  const kmh = channels.filter((c) => c.unit?.trim().toLowerCase() === 'km/h');
  const named = kmh.find((c) => /geschwindigkeit|speed|tempo/i.test(c.name));
  return (named ?? kmh[0])?.id ?? null;
}

/** Time where the speed crosses `target` between samples i-1 and i (linear interpolation). */
function crossing(times: number[], values: number[], i: number, target: number) {
  const t0 = times[i - 1]!;
  const t1 = times[i]!;
  const v0 = values[i - 1]!;
  const v1 = values[i]!;
  if (v1 === v0) return t1;
  return t0 + ((target - v0) / (v1 - v0)) * (t1 - t0);
}

/**
 * Finds every uninterrupted acceleration from `from` to `to` km/h. A run starts where the speed crosses
 * `from` upwards (the rollout speed for standing starts) and ends where it reaches `to`; it is dropped
 * when the speed falls back by more than a gear-change dip before that.
 */
export function detectRuns(times: number[], values: number[], from: number, to: number): PerformanceRun[] {
  const startAt = from === 0 ? ROLLOUT_KMH : from;
  const runs: PerformanceRun[] = [];
  let start: { t: number; index: number } | null = null;
  let peak = 0;
  for (let i = 1; i < values.length; i++) {
    const v = values[i]!;
    const prev = values[i - 1]!;
    if (!start) {
      if (prev < startAt && v >= startAt) {
        start = { t: crossing(times, values, i, startAt), index: i };
        peak = v;
      }
    } else if (v < peak - MAX_DIP_KMH) {
      start = null;
      // The drop may itself end below the start speed; the next upward crossing opens a new run.
      i--;
      continue;
    } else {
      peak = Math.max(peak, v);
    }
    if (start && v >= to) {
      const end = crossing(times, values, i, to);
      let maxGapS = 0;
      for (let j = start.index; j <= i; j++) maxGapS = Math.max(maxGapS, times[j]! - times[j - 1]!);
      runs.push({ from, to, seconds: Math.round((end - start.t) * 100) / 100, startT: Math.round(start.t * 100) / 100, maxGapS: Math.round(maxGapS * 100) / 100 });
      start = null;
    }
  }
  return runs;
}

/** All runs of all segments in a log, fastest first per segment. */
export function analysePerformance(
  channels: Pick<LogChannel, 'id' | 'name' | 'unit'>[],
  series: Record<string, [number[], number[]]>,
): PerformanceRun[] {
  const speedId = findSpeedChannel(channels);
  const data = speedId ? series[speedId] : undefined;
  if (!data) return [];
  const [times, values] = data;
  return PERFORMANCE_SEGMENTS.flatMap(([from, to]) => detectRuns(times, values, from, to).sort((a, b) => a.seconds - b.seconds));
}
