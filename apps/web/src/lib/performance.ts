import { PERFORMANCE_SEGMENTS, type PerformanceSegment } from '@virage/shared';
import type { LogPerformance, PerformanceRun, VersionSummary } from './types';

export const SEGMENT_LABELS: Record<PerformanceSegment, string> = {
  '0-100': '0–100 km/h',
  '80-120': '80–120 km/h',
  '100-200': '100–200 km/h',
  'quarter-mile': '¼ Meile',
};

const timeFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "5,65 s". */
export const formatRunTime = (seconds: number) => `${timeFormat.format(seconds)} s`;

/** Sampling slower than this makes a time only roughly comparable. */
export const PRECISE_GAP_S = 0.5;

const tenthsFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const toTenths = ({ seconds }: PerformanceRun) => Math.round(seconds * 10);

/** "5,6 s", or "etwa 5,6 s" if the log is too coarse for that. */
export const describeRun = (run: PerformanceRun) => `${run.maxGapS > PRECISE_GAP_S ? 'etwa ' : ''}${tenthsFormat.format(toTenths(run) / 10)} s`;

/** "−0,7 s", the difference between the times as they are written. */
export function describeGain(before: PerformanceRun, after: PerformanceRun): string {
  const gain = toTenths(after) - toTenths(before);
  return `${gain > 0 ? '+' : gain < 0 ? '−' : '±'}${tenthsFormat.format(Math.abs(gain) / 10)} s`;
}

export interface BestRun {
  run: PerformanceRun;
  logId: string;
  logTitle: string;
}

export interface VersionPerformance {
  versionId: string | null;
  best: Partial<Record<PerformanceSegment, BestRun>>;
}

/** Best time per segment for every version (logs without a version form their own group). */
export function bestByVersion(entries: LogPerformance[]): VersionPerformance[] {
  const groups = new Map<string | null, VersionPerformance>();
  for (const entry of entries) {
    let group = groups.get(entry.versionId);
    if (!group) {
      group = { versionId: entry.versionId, best: {} };
      groups.set(entry.versionId, group);
    }
    for (const run of entry.runs) {
      const current = group.best[run.segment];
      if (!current || run.seconds < current.run.seconds) group.best[run.segment] = { run, logId: entry.logId, logTitle: entry.title };
    }
  }
  return [...groups.values()];
}

export interface BuildComparison {
  before: VersionSummary;
  after: VersionSummary;
  runs: { segment: PerformanceSegment; before: PerformanceRun; after: PerformanceRun }[];
}

/** What the car has gained: the best times of the last build against those of the first one, as far as both were measured. */
export function compareBuilds(entries: LogPerformance[], versions: VersionSummary[]): BuildComparison | null {
  const best = new Map(bestByVersion(entries).map((group) => [group.versionId, group.best]));
  const measured = versions.filter(({ id }) => best.has(id)).sort((a, b) => a.number - b.number);
  for (const after of measured.toReversed()) {
    for (const before of measured) {
      if (before.number >= after.number) break;
      const runs = PERFORMANCE_SEGMENTS.flatMap(({ id: segment }) => {
        const [from, to] = [best.get(before.id)![segment], best.get(after.id)![segment]];
        return from && to ? [{ segment, before: from.run, after: to.run }] : [];
      });
      if (runs.length > 0) return { before, after, runs };
    }
  }
  return null;
}
