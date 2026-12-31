import { describe, expect, it } from 'vitest';
import type { SnapshotPart } from '@virage/shared';
import type { VehicleSnapshot } from './db/schema.js';
import { diffFields, diffSnapshots, versionStarts } from './history.js';

const part = (id: string, overrides: Partial<SnapshotPart> = {}): SnapshotPart => ({
  id,
  name: `Part ${id}`,
  brand: null,
  partNumber: null,
  category: 'other',
  priceCents: 10_000,
  quantity: 1,
  projectId: 'p1',
  ...overrides,
});

const snapshot = (vehicle: VehicleSnapshot['vehicle'], parts: SnapshotPart[]): VehicleSnapshot => ({ vehicle, parts });

describe('diffFields', () => {
  it('returns only changed fields and treats missing as null', () => {
    expect(diffFields({ a: 1, b: 'x', c: null }, { a: 2, b: 'x' }, ['a', 'b', 'c'])).toEqual({ a: [1, 2] });
  });

  it('describes creation and deletion against null', () => {
    expect(diffFields(null, { a: 1, b: null }, ['a', 'b'])).toEqual({ a: [null, 1] });
    expect(diffFields({ a: 1 }, null, ['a'])).toEqual({ a: [1, null] });
  });
});

describe('diffSnapshots', () => {
  it('reports spec changes, added, removed and changed parts with the cost delta', () => {
    const from = snapshot({ powerKw: 169, mileageKm: 90_000 }, [part('keep'), part('gone', { priceCents: 5_000 })]);
    const to = snapshot({ powerKw: 221, mileageKm: 90_000 }, [
      part('keep', { quantity: 2 }),
      part('new', { priceCents: 129_900 }),
    ]);
    const diff = diffSnapshots(from, to);
    expect(diff.vehicle).toEqual({ powerKw: [169, 221] });
    expect(diff.partsAdded.map((p) => p.id)).toEqual(['new']);
    expect(diff.partsRemoved.map((p) => p.id)).toEqual(['gone']);
    expect(diff.partsChanged).toEqual([{ id: 'keep', name: 'Part keep', changes: { quantity: [1, 2] } }]);
    // before: 10.000 + 5.000; after: 2 × 10.000 + 129.900
    expect(diff.costDeltaCents).toBe(149_900 - 15_000);
  });

  it('is empty for identical snapshots', () => {
    const s = snapshot({ powerKw: 169 }, [part('a')]);
    expect(diffSnapshots(s, s)).toEqual({
      vehicle: {},
      partsAdded: [],
      partsRemoved: [],
      partsChanged: [],
      costDeltaCents: 0,
    });
  });

  it('counts parts without a price as zero', () => {
    const diff = diffSnapshots(snapshot({}, []), snapshot({}, [part('a', { priceCents: null, quantity: 3 })]));
    expect(diff.costDeltaCents).toBe(0);
  });
});

describe('versionStarts', () => {
  const version = (id: string, createdAt: string, ...parts: string[]) => ({ id, createdAt, snapshot: snapshot({}, parts.map((name) => part(name))) });
  const installed = new Map([['software', '2024-02-10'], ['downpipe', '2024-02-11'], ['coilovers', '2025-04-05'], ['late', '2027-01-01']]);

  it('begins with the last new part, not on the day it was written down', () => {
    const stock = version('v1', '2026-12-26T10:00:00.000Z');
    const stage1 = version('v2', '2026-12-26T10:01:00.000Z', 'software', 'downpipe');
    const chassis = version('v3', '2026-12-26T10:02:00.000Z', 'software', 'downpipe', 'coilovers');
    expect([...versionStarts([stock, stage1, chassis], installed)]).toEqual([['v1', null], ['v2', '2024-02-11'], ['v3', '2025-04-05']]);
  });

  it('begins on the day it was saved if nothing tells better', () => {
    const first = version('v1', '2025-05-01T10:00:00.000Z', 'coilovers', 'unknown');
    const removed = version('v2', '2025-08-16T10:00:00.000Z', 'unknown');
    const undated = version('v3', '2025-09-01T10:00:00.000Z', 'unknown', 'nameless');
    const changedLater = version('v4', '2026-01-01T10:00:00.000Z', 'unknown', 'nameless', 'late');
    expect([...versionStarts([first, removed, undated, changedLater], installed).values()]).toEqual(['2025-04-05', '2025-08-16', '2025-09-01', '2026-01-01']);
  });

  it('never begins before the version it follows', () => {
    const chassis = version('v1', '2025-04-06T10:00:00.000Z', 'coilovers');
    const forgotten = version('v2', '2025-06-01T10:00:00.000Z', 'coilovers', 'downpipe');
    expect([...versionStarts([chassis, forgotten], installed).values()]).toEqual(['2025-04-05', '2025-04-05']);
  });
});
