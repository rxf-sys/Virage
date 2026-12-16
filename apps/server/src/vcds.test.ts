import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decodeLog, LogParseError, parseRecordedAt, parseVcdsCsv, splitCsvLine } from './vcds.js';

const fixture = (name: string) =>
  decodeLog(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'test/fixtures', name)));

describe('splitCsvLine', () => {
  it('splits on the delimiter and honours quotes', () => {
    expect(splitCsvLine('a, b ,"c,d","e ""f"""', ',')).toEqual(['a', 'b', 'c,d', 'e "f"']);
    expect(splitCsvLine('1,5;2', ';')).toEqual(['1,5', '2']);
  });
});

describe('parseRecordedAt', () => {
  it('reads the VCDS date line', () => {
    expect(parseRecordedAt(['Thursday', '04', 'September', '2003', '16:11:49'])).toBe('2003-09-04T16:11:49');
    expect(parseRecordedAt(['Saturday', '14', 'December', '2026', '10:05:33:12345'])).toBe('2026-12-14T10:05:33');
    expect(parseRecordedAt(['no', 'date'])).toBeNull();
  });
});

describe('parseVcdsCsv', () => {
  it('parses classic measuring blocks with one time stamp per group', () => {
    const log = parseVcdsCsv(fixture('vcds-groups.csv'));
    expect(log.recordedAt).toBe('2003-09-04T16:11:49');
    expect(log.source).toBe('038 906 019 KE');
    expect(log.channels).toHaveLength(12);
    expect(log.channels[0]).toMatchObject({ name: "RPM's", unit: '/min', group: '003', min: 819, max: 3100, count: 3 });
    expect(log.channels.find((c) => c.name === 'Boost' && c.group === '011')).toMatchObject({ unit: 'mbar', max: 2300 });
    // Times start at the earliest stamp of all groups; each group keeps its own stamps.
    expect(log.series.c0![0]).toEqual([0, 1, 1.98]);
    expect(log.series.c4![0]).toEqual([0.34, 1.34, 2.32]);
    expect(log.durationS).toBe(2.66);
    expect(log.sampleCount).toBe(3);
  });

  it('parses advanced measuring values with marker and ANSI-encoded units', () => {
    const log = parseVcdsCsv(fixture('vcds-uds.csv'));
    expect(log.recordedAt).toBe('2026-12-14T10:05:33');
    expect(log.source).toContain('VCDS Version: Release 25.3.0');
    expect(log.channels.map((c) => `${c.name} [${c.unit}]`)).toEqual([
      'Engine speed [/min]',
      'Boost pressure actual [hPa]',
      'Oil temperature [°C]',
    ]);
    expect(log.markers).toEqual([0.5]);
    // Empty cells are skipped, not read as zero.
    expect(log.channels[2]).toMatchObject({ min: 88, max: 90, count: 3, avg: 89 });
    expect(log.series.c2).toEqual([
      [0, 0.5, 1.5],
      [88, 89, 90],
    ]);
  });

  it('accepts files re-saved with semicolons and decimal commas', () => {
    const log = parseVcdsCsv('Marker;TIME;Speed\n;STAMP;km/h\n;0,5;12,5\n;1,0;20\n');
    expect(log.series.c0).toEqual([
      [0, 0.5],
      [12.5, 20],
    ]);
  });

  it('rejects files that are not VCDS logs', () => {
    expect(() => parseVcdsCsv('')).toThrow(LogParseError);
    expect(() => parseVcdsCsv('a,b,c\n1,2,3\n')).toThrow(/TIME STAMP/);
    expect(() => parseVcdsCsv('TIME STAMP,x\n/min,y\nfoo,bar\n')).toThrow(/keine Messwerte/);
  });
});
