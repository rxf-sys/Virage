import { describe, expect, it } from 'vitest';
import { EMPTY_TIMELINE, makeEntry, makeLog, makeVersion } from '../test/mockApi';
import { recordingsOf } from './recordings';
import type { CodingScan, ControlUnit } from './types';

const unit = (address: string, coding: string): ControlUnit => ({ address, name: `Gerät ${address}`, partNumber: '5Q0 937 084', component: 'BCM', coding, subsystems: [] });

const scan = (patch: Partial<CodingScan>): CodingScan => ({
  id: 'c1', vehicleId: 'v1', versionId: null, scannedAt: '2026-01-02T10:00:00', mileageKm: 70_000, originalName: 'scan.txt', units: [unit('01', '0010'), unit('09', '0100')],
  createdAt: '2026-01-03T00:00:00.000Z', ...patch,
});

describe('recordingsOf', () => {
  it('puts logs and scans in one order, newest first', () => {
    const recordings = recordingsOf({
      logs: [makeLog({ id: 'l1', recordedAt: '2026-03-14T10:05:33' }), makeLog({ id: 'l2', recordedAt: null, createdAt: '2026-01-02T18:00:00.000Z' })],
      scans: [scan({ id: 'c2', scannedAt: '2026-06-06T10:00:00' }), scan({})],
      versions: [],
      timeline: undefined,
    });
    expect(recordings.map(({ path, date }) => [path, date])).toEqual([
      ['/vehicles/v1/codings/c2', '2026-06-06'],
      ['/logs/l1', '2026-03-14'],
      ['/logs/l2', '2026-01-02'],
      ['/vehicles/v1/codings/c1', '2026-01-02'],
    ]);
  });

  it('tells how long a log is, what was built then and what it contains', () => {
    const channels = ['Engine speed', 'Boost pressure actual', 'Vehicle speed', 'Lambda actual', 'Throttle valve'].map((name, i) => ({
      id: `c${i}`, name, unit: '', group: null, min: 0, max: 1, avg: 0, count: 2,
    }));
    const [five, four] = recordingsOf({
      logs: [makeLog({ versionId: 'ver1', channels }), makeLog({ id: 'l2', channels: channels.slice(0, 4) })],
      scans: [],
      versions: [makeVersion()],
      timeline: undefined,
    });
    expect(five).toMatchObject({ title: 'Vollgas 3. Gang', details: expect.stringMatching(/^1,5 s · V1 · Serie · [^,]+, [^,]+, [^,]+ und 2 weitere$/) });
    // Naming the last one takes no more room than counting it.
    expect(four!.details).toMatch(/^1,5 s · [^,]+, [^,]+, [^,]+, [^,]+$/);
  });

  it('tells what has changed from one scan to the next', () => {
    const recordings = recordingsOf({
      logs: [],
      scans: [
        scan({ id: 'c4', scannedAt: '2026-09-01T10:00:00', units: [unit('01', '0020'), unit('09', '0200')] }),
        scan({ id: 'c3', scannedAt: '2026-08-01T10:00:00', units: [unit('01', '0020'), unit('09', '0100')] }),
        scan({ id: 'c2', scannedAt: '2026-07-01T10:00:00', versionId: 'ver1' }),
        scan({}),
      ],
      versions: [makeVersion()],
      timeline: undefined,
    });
    expect(recordings.map(({ title, details }) => [title, details])).toEqual([
      ['Auto-Scan', 'Ein Steuergerät geändert seit dem vorigen Scan'],
      ['Auto-Scan', 'Ein Steuergerät geändert seit dem vorigen Scan'],
      ['Auto-Scan', 'V1 · Serie · Keine Änderungen seit dem vorigen Scan'],
      ['Auto-Scan', 'Erster Scan mit 2 Steuergeräten'],
    ]);
    const [single] = recordingsOf({ logs: [], scans: [scan({ units: [unit('01', '0010')] })], versions: [], timeline: undefined });
    expect(single!.details).toBe('Erster Scan mit einem Steuergerät');
  });

  it('has the mileage of the day from the past of the car', () => {
    const timeline = { ...EMPTY_TIMELINE, entries: [makeEntry({ kind: 'measurement', path: '/logs/l1', mileageKm: 78_412, estimated: true })] };
    const [log, other] = recordingsOf({ logs: [makeLog(), makeLog({ id: 'l2' })], scans: [], versions: [], timeline });
    expect(log).toMatchObject({ mileageKm: 78_412, estimated: true });
    expect(other).toMatchObject({ mileageKm: null });
  });
});
