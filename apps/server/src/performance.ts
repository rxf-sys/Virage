import { type LogChannel, PERFORMANCE_SEGMENTS, type PerformanceRun } from '@virage/shared';

/** A timed stretch of a log. */
export type Run = Omit<PerformanceRun, 'segment'>;

/** A standing start counts from this speed, so the time does not depend on how long the car stood still. */
const ROLLOUT_KMH = 1;
/** A drop of more than this below the run's best speed ends the run (gear change dips are smaller). */
const MAX_DIP_KMH = 3;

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

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

function largestGap(times: number[], first: number, last: number) {
  let gap = 0;
  for (let i = first; i <= last; i++) gap = Math.max(gap, times[i]! - times[i - 1]!);
  return gap;
}

/** An acceleration that has not ended yet. */
interface Attempt {
  startT: number;
  /** Index of the first sample after the start. */
  first: number;
  /** Highest speed so far. */
  peak: number;
}

/**
 * Finds every uninterrupted acceleration that starts where the speed crosses `from` upwards (the rollout speed for
 * standing starts). `finish` looks at every sample and returns when and at which speed the run ended, if it did.
 * A run is dropped when the speed falls back by more than a gear-change dip before that.
 */
function findRuns(
  times: number[],
  values: number[],
  from: number,
  finish: (attempt: Attempt, i: number) => { t: number; kmh: number } | undefined,
): Run[] {
  const startAt = from === 0 ? ROLLOUT_KMH : from;
  const runs: Run[] = [];
  let attempt: Attempt | null = null;
  for (let i = 1; i < values.length; i++) {
    const v = values[i]!;
    if (attempt && v < attempt.peak - MAX_DIP_KMH) attempt = null;
    // The drop may itself end below the start speed, so the next upward crossing opens a new run.
    if (!attempt && values[i - 1]! < startAt && v >= startAt) {
      attempt = { startT: crossing(times, values, i, startAt), first: i, peak: v };
    }
    if (!attempt) continue;
    attempt.peak = Math.max(attempt.peak, v);
    const end = finish(attempt, i);
    if (end) {
      runs.push({
        seconds: round(end.t - attempt.startT),
        startT: round(attempt.startT),
        endKmh: round(end.kmh, 1),
        maxGapS: round(largestGap(times, attempt.first, i)),
      });
      attempt = null;
    }
  }
  return runs;
}

/** Accelerations between two speeds in km/h. */
export const detectRuns = (times: number[], values: number[], from: number, to: number): Run[] =>
  findRuns(times, values, from, (_, i) => (values[i]! >= to ? { t: crossing(times, values, i, to), kmh: to } : undefined));

/** Times over a distance from a standstill; the distance is the area below the speed curve. */
export function detectDistanceRuns(times: number[], values: number[], metres: number): Run[] {
  let driven = 0;
  return findRuns(times, values, 0, (attempt, i) => {
    const isFirst = i === attempt.first;
    if (isFirst) driven = 0;
    const t0 = isFirst ? attempt.startT : times[i - 1]!;
    const v0 = (isFirst ? ROLLOUT_KMH : values[i - 1]!) / 3.6;
    const v1 = values[i]! / 3.6;
    const dt = times[i]! - t0;
    const step = ((v0 + v1) / 2) * dt;
    const missing = metres - driven;
    driven += step;
    if (step < missing) return undefined;
    // The speed changes evenly between two samples: solve missing = v0·t + a/2·t² for t.
    const a = dt > 0 ? (v1 - v0) / dt : 0;
    const t = (2 * missing) / (v0 + Math.sqrt(Math.max(0, v0 * v0 + 2 * a * missing)));
    return { t: t0 + t, kmh: (v0 + a * t) * 3.6 };
  });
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
  return PERFORMANCE_SEGMENTS.flatMap((segment) => {
    const runs = 'metres' in segment ? detectDistanceRuns(times, values, segment.metres) : detectRuns(times, values, segment.from, segment.to);
    return runs.sort((a, b) => a.seconds - b.seconds).map((run) => ({ segment: segment.id, ...run }));
  });
}
