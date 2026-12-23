import type { PerformanceSegment } from '@virage/shared';
import type { LogPerformance, PerformanceRun } from './types';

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
