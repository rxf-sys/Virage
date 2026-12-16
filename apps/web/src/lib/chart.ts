/** Helpers for the SVG line charts of measuring logs. */

export interface Point {
  t: number;
  v: number;
}

/**
 * Reduces a series to at most ~2 points per bucket (min and max, in time order), so peaks survive
 * while a long log still draws quickly.
 */
export function downsample(times: number[], values: number[], buckets: number): Point[] {
  const n = Math.min(times.length, values.length);
  if (n <= buckets * 2) return Array.from({ length: n }, (_, i) => ({ t: times[i]!, v: values[i]! }));
  const out: Point[] = [];
  const size = n / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * size);
    const end = Math.min(n, Math.floor((b + 1) * size));
    let minI = start;
    let maxI = start;
    for (let i = start; i < end; i++) {
      if (values[i]! < values[minI]!) minI = i;
      if (values[i]! > values[maxI]!) maxI = i;
    }
    for (const i of minI <= maxI ? [minI, maxI] : [maxI, minI]) {
      if (out.length === 0 || out[out.length - 1]!.t !== times[i]) out.push({ t: times[i]!, v: values[i]! });
    }
  }
  return out;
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

/** "Nice" axis ticks (1, 2, 2.5, 5 × 10^n) covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const raw = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    ticks.push(Math.round(v / step) * step);
  }
  return ticks.map((v) => Number(v.toPrecision(12)));
}

/** Value domain with a little headroom; a flat series gets a symmetric band around its value. */
export function domain(values: number[][]): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const list of values) {
    for (const v of list) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (!Number.isFinite(min)) return [0, 1];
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
