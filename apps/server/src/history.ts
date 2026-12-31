import { type Comparison, dayOf, type FieldDiff, type SnapshotPart } from '@virage/shared';
import { and, asc, desc, eq, max, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import {
  changes,
  type ChangeRow,
  parts,
  type VehicleRow,
  type VehicleSnapshot,
  vehicles,
  versions,
  type VersionRow,
} from './db/schema.js';
import { newId } from './ids.js';

/** Vehicle fields that make up a build version. Notes and file references are not part of the spec. */
export const SPEC_FIELDS = [
  'make',
  'model',
  'variant',
  'vin',
  'hsn',
  'tsn',
  'firstRegistration',
  'engineCode',
  'gearbox',
  'colorName',
  'colorCode',
  'powerKw',
  'weightKg',
  'licensePlate',
  'mileageKm',
] as const satisfies readonly (keyof VehicleRow)[];

const SNAPSHOT_PART_FIELDS = ['name', 'brand', 'partNumber', 'category', 'priceCents', 'quantity'] as const;

/** Returns the fields whose values differ. Missing keys count as null. */
export function diffFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  fields: readonly string[],
): FieldDiff {
  const out: FieldDiff = {};
  for (const field of fields) {
    const a = before?.[field] ?? null;
    const b = after?.[field] ?? null;
    if (a !== b) out[field] = [a, b];
  }
  return out;
}

export interface ChangeInput {
  vehicleId: string;
  entity: ChangeRow['entity'];
  entityId: string;
  action: ChangeRow['action'];
  label: string;
  diff: FieldDiff;
}

/** Appends to the change log. Updates without any changed field are not recorded. */
export function recordChange(orm: Db, input: ChangeInput): void {
  if (input.action === 'update' && Object.keys(input.diff).length === 0) return;
  orm
    .insert(changes)
    .values({ ...input, id: newId() })
    .run();
}

export function listChanges(orm: Db, vehicleId: string, limit: number): ChangeRow[] {
  return orm
    .select()
    .from(changes)
    .where(eq(changes.vehicleId, vehicleId))
    // rowid follows insertion order, which stays exact when several changes share a timestamp.
    .orderBy(desc(sql`rowid`))
    .limit(limit)
    .all();
}

/** Current spec and installed parts of a vehicle. */
export function buildSnapshot(orm: Db, vehicle: VehicleRow): VehicleSnapshot {
  const spec: VehicleSnapshot['vehicle'] = {};
  for (const field of SPEC_FIELDS) spec[field] = vehicle[field];
  const installed = orm
    .select()
    .from(parts)
    .where(and(eq(parts.vehicleId, vehicle.id), eq(parts.status, 'installed')))
    .orderBy(asc(parts.createdAt), asc(parts.id))
    .all();
  return {
    vehicle: spec,
    parts: installed.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      partNumber: p.partNumber,
      category: p.category,
      priceCents: p.priceCents,
      quantity: p.quantity,
      projectId: p.projectId,
    })),
  };
}

export function currentSnapshot(orm: Db, vehicleId: string): VehicleSnapshot | undefined {
  const vehicle = orm.select().from(vehicles).where(eq(vehicles.id, vehicleId)).get();
  return vehicle ? buildSnapshot(orm, vehicle) : undefined;
}

/** Saves the current state as the next numbered version. */
export function createVersion(
  orm: Db,
  vehicleId: string,
  input: { label: string; note?: string | null; projectId?: string | null },
): VersionRow {
  return orm.transaction((tx) => {
    const snapshot = currentSnapshot(tx, vehicleId);
    if (!snapshot) throw new Error(`vehicle ${vehicleId} not found`);
    const last = tx
      .select({ value: max(versions.number) })
      .from(versions)
      .where(eq(versions.vehicleId, vehicleId))
      .get();
    const row = tx
      .insert(versions)
      .values({
        id: newId(),
        vehicleId,
        number: (last?.value ?? 0) + 1,
        label: input.label,
        note: input.note ?? null,
        projectId: input.projectId ?? null,
        snapshot,
      })
      .returning()
      .get();
    recordChange(tx, {
      vehicleId,
      entity: 'version',
      entityId: row.id,
      action: 'create',
      label: `V${row.number} · ${row.label}`,
      diff: {},
    });
    return row;
  });
}

const later = (a: string | null, b: string) => (a !== null && a > b ? a : b);

/**
 * The day from which on the car was what a version describes, for all versions of a vehicle in their order. They are
 * often saved long after a conversion, so the last install date of the new parts counts, else the day of saving.
 * Null for a first version without parts: the car has been like that from the beginning.
 */
export function versionStarts(rows: Pick<VersionRow, 'id' | 'createdAt' | 'snapshot'>[], installedAt: Map<string, string | null>): Map<string, string | null> {
  const starts = new Map<string, string | null>();
  let known: SnapshotPart[] = [];
  let previous: string | null = null;
  for (const { id, createdAt, snapshot } of rows) {
    const added = snapshot.parts.filter((part) => !known.some((other) => other.id === part.id));
    if (starts.size > 0 || added.length > 0) {
      const saved = dayOf(createdAt);
      const installed = added.flatMap((part) => installedAt.get(part.id) ?? []).sort().at(-1) ?? saved;
      previous = later(previous, installed < saved ? installed : saved);
    }
    starts.set(id, previous);
    known = snapshot.parts;
  }
  return starts;
}

const partCost = (p: Pick<SnapshotPart, 'priceCents' | 'quantity'>) => (p.priceCents ?? 0) * p.quantity;

export interface PartChange {
  id: string;
  name: string;
  changes: FieldDiff;
}

/** Compares two snapshots: changed spec fields and installed parts added, removed or changed. */
export function diffSnapshots(from: VehicleSnapshot, to: VehicleSnapshot): Comparison['diff'] {
  const fromParts = new Map(from.parts.map((p) => [p.id, p]));
  const toParts = new Map(to.parts.map((p) => [p.id, p]));
  const partsChanged: PartChange[] = [];
  for (const [id, after] of toParts) {
    const before = fromParts.get(id);
    if (!before) continue;
    const fieldDiff = diffFields({ ...before }, { ...after }, SNAPSHOT_PART_FIELDS);
    if (Object.keys(fieldDiff).length > 0) partsChanged.push({ id, name: after.name, changes: fieldDiff });
  }
  const sum = (list: SnapshotPart[]) => list.reduce((total, p) => total + partCost(p), 0);
  return {
    vehicle: diffFields(from.vehicle, to.vehicle, SPEC_FIELDS),
    partsAdded: to.parts.filter((p) => !fromParts.has(p.id)),
    partsRemoved: from.parts.filter((p) => !toParts.has(p.id)),
    partsChanged,
    costDeltaCents: sum(to.parts) - sum(from.parts),
  };
}
