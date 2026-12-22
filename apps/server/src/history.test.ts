import { describe, expect, it } from 'vitest';
import type { SnapshotPart } from '@virage/shared';
import type { VehicleSnapshot } from './db/schema.js';
import { diffFields, diffSnapshots } from './history.js';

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
