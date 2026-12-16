import type { LogPerformance, PerformanceRun } from './types';

export const SEGMENTS: [number, number][] = [
  [0, 100],
  [100, 200],
];

const timeFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "5,65 s". */
export const formatRunTime = (seconds: number) => `${timeFormat.format(seconds)} s`;

/** "0–100 km/h". */
export const segmentLabel = (from: number, to: number) => `${from}–${to} km/h`;

/** Sampling slower than this makes a time only roughly comparable. */
export const PRECISE_GAP_S = 0.5;

export interface BestRun {
  run: PerformanceRun;
  logId: string;
  logTitle: string;
}

export interface VersionPerformance {
  versionId: string | null;
  /** Best run per segment key "from-to". */
  best: Record<string, BestRun>;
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
      const key = `${run.from}-${run.to}`;
      const current = group.best[key];
      if (!current || run.seconds < current.run.seconds) group.best[key] = { run, logId: entry.logId, logTitle: entry.title };
    }
  }
  return [...groups.values()];
}
