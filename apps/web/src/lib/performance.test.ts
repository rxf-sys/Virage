import type { PerformanceSegment } from '@virage/shared';
import { describe, expect, it } from 'vitest';
import { makeVersion } from '../test/mockApi';
import { bestByVersion, compareBuilds, formatRunTime } from './performance';

const run = (segment: PerformanceSegment, seconds: number) => ({ segment, seconds, startT: 0, endKmh: 100, maxGapS: 0.2 });
const log = (versionId: string | null, runs: Record<string, number>) => ({
  logId: `log-${versionId}`,
  title: '',
  versionId,
  recordedAt: '',
  runs: Object.entries(runs).map(([segment, seconds]) => run(segment as PerformanceSegment, seconds)),
});

describe('performance helpers', () => {
  it('formats times', () => {
    expect(formatRunTime(5.6)).toBe('5,60 s');
  });

  it('keeps the best run per segment and version', () => {
    const groups = bestByVersion([
      { logId: 'a', title: 'A', versionId: 'v1', recordedAt: '', runs: [run('0-100', 6.1), run('0-100', 5.9)] },
      { logId: 'b', title: 'B', versionId: 'v1', recordedAt: '', runs: [run('0-100', 6.0), run('100-200', 14.2)] },
      { logId: 'c', title: 'C', versionId: null, recordedAt: '', runs: [run('0-100', 6.4)] },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]!.best['0-100']).toMatchObject({ logId: 'a', run: { seconds: 5.9 } });
    expect(groups[0]!.best['100-200']).toMatchObject({ logId: 'b' });
    expect(groups[1]).toMatchObject({ versionId: null });
  });
});

describe('compareBuilds', () => {
  const versions = [1, 2, 3].map((number) => makeVersion({ id: `v${number}`, number })).reverse();
  const inShort = (entries: Parameters<typeof compareBuilds>[0]) => {
    const result = compareBuilds(entries, versions);
    return result && { from: result.before.id, to: result.after.id, runs: result.runs.map((r) => [r.segment, r.before.seconds, r.after.seconds]) };
  };

  it('sets the last build against the first one', () => {
    expect(inShort([log('v3', { '0-100': 5.2 }), log('v1', { '0-100': 6.2 }), log('v2', { '0-100': 5.9 })])).toEqual({ from: 'v1', to: 'v3', runs: [['0-100', 6.2, 5.2]] });
  });

  it('leaves out what only one of them was measured in', () => {
    const entries = [log('v1', { 'quarter-mile': 14.3, '0-100': 6.2, '80-120': 3.9 }), log('v2', { '100-200': 11.8, 'quarter-mile': 13.5, '0-100': 5.5 })];
    expect(inShort(entries)).toEqual({ from: 'v1', to: 'v2', runs: [['0-100', 6.2, 5.5], ['quarter-mile', 14.3, 13.5]] });
  });

  it('goes back to an earlier build if the last one cannot be compared', () => {
    expect(inShort([log('v1', { '100-200': 15.8 }), log('v2', { '100-200': 11.8 }), log('v3', { '0-100': 5.2 })])).toMatchObject({ from: 'v1', to: 'v2' });
  });

  it('needs two builds', () => {
    expect(inShort([])).toBeNull();
    expect(inShort([log('v1', { '0-100': 6.2 }), log('v1', { '0-100': 6 }), log(null, { '0-100': 5.5 })])).toBeNull();
    expect(inShort([log('v1', { '0-100': 6.2 }), log('v2', { '100-200': 11.8 })])).toBeNull();
  });
});
