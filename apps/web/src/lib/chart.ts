/** Helpers for the line charts of measuring logs. */

/** Visible part of the time axis in seconds. */
export type TimeRange = [from: number, to: number];

/** Closer than this, there are no values left to see: VCDS measures a few times per second. */
export const MIN_SPAN_S = 1;

/** A range inside of [0, xMax] that is not too short; null when it covers everything. */
export function clampRange([from, to]: TimeRange, xMax: number): TimeRange | null {
  const span = Math.max(Math.min(MIN_SPAN_S, xMax), Math.abs(to - from));
  if (span >= xMax * 0.995) return null;
  const start = Math.min(Math.max(0, Math.min(from, to)), xMax - span);
  return [start, start + span];
}

/** Makes the range `factor` times as long while the moment `t` keeps its place in it. */
export function scaleRange([from, to]: TimeRange, factor: number, t = (from + to) / 2): TimeRange {
  return [t - (t - from) * factor, t + (to - t) * factor];
}

/** Index of the sample closest to `t` in an ascending time array, or -1 when empty. */
export function nearestIndex(times: number[], t: number): number {
  if (times.length === 0) return -1;
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid]! < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(times[lo - 1]! - t) <= Math.abs(times[lo]! - t)) return lo - 1;
  return lo;
}

/** How many seconds a sample may be away from a moment to count as its value. */
export const sampleReach = ([from, to]: TimeRange) => Math.max(0.5, (to - from) / 100);

/** The value measured at `t`, unless the recording has a gap there or does not reach that far. */
export function valueAt(times: number[], values: number[], t: number, range: TimeRange): number | undefined {
  const i = nearestIndex(times, t);
  return i >= 0 && Math.abs(times[i]! - t) <= sampleReach(range) ? values[i] : undefined;
}

export function maxWithin(times: number[], values: number[], [from, to]: TimeRange): number | undefined {
  let max: number | undefined;
  for (let i = 0; i < times.length; i++) {
    if (times[i]! >= from && times[i]! <= to && (max === undefined || values[i]! > max)) max = values[i];
  }
  return max;
}

/** Bounds of a value axis with a little headroom; a flat series gets a symmetric band around its value. */
export function paddedRange(min: number | null, max: number | null): [number, number] {
  if (min === null || max === null || !Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) return [min - 1, max + 1];
  const pad = (max - min) * 0.08;
  return [min >= 0 && min - pad < 0 ? 0 : min - pad, max + pad];
}

const secondsFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** Seconds as "42,5 s" or "3:05 min". */
export function formatSeconds(s: number): string {
  if (s < 60) return `${secondsFormat.format(s)} s`;
  const minutes = Math.floor(s / 60);
  return `${minutes}:${String(Math.floor(s % 60)).padStart(2, '0')} min`;
}

const valueFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
export const formatValue = (v: number) => valueFormat.format(v);

const deltaFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
/** A difference with its sign: "+120", "−3,5". */
export const formatDelta = (v: number) => deltaFormat.format(v).replace('-', '−');
