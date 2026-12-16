import { describe, expect, it } from 'vitest';
import { bestByVersion, formatRunTime, segmentLabel } from './performance';

const run = (from: number, to: number, seconds: number) => ({ from, to, seconds, startT: 0, maxGapS: 0.2 });

describe('performance helpers', () => {
  it('formats times and segments', () => {
    expect(formatRunTime(5.6)).toBe('5,60 s');
    expect(segmentLabel(100, 200)).toBe('100–200 km/h');
  });

  it('keeps the best run per segment and version', () => {
    const groups = bestByVersion([
      { logId: 'a', title: 'A', versionId: 'v1', recordedAt: '', runs: [run(0, 100, 6.1), run(0, 100, 5.9)] },
      { logId: 'b', title: 'B', versionId: 'v1', recordedAt: '', runs: [run(0, 100, 6.0), run(100, 200, 14.2)] },
      { logId: 'c', title: 'C', versionId: null, recordedAt: '', runs: [run(0, 100, 6.4)] },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]!.best['0-100']).toMatchObject({ logId: 'a', run: { seconds: 5.9 } });
    expect(groups[0]!.best['100-200']).toMatchObject({ logId: 'b' });
    expect(groups[1]).toMatchObject({ versionId: null });
  });
});
