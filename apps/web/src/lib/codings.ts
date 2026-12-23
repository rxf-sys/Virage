import { formatDate, formatNumber } from './format';
import { versionLabel } from './logs';
import type { CodedPart, CodingScan, ControlUnit, VersionSummary } from './types';

export interface PartChange {
  /** What has changed, e.g. "Codierung" or "Untergerät 1, Codierung". */
  field: string;
  from: string | null;
  to: string | null;
  /** The bytes that differ in a long coding, in the words of VCDS. */
  bytes: string[];
}

export interface UnitChange {
  address: string;
  name: string;
  kind: 'changed' | 'added' | 'removed' | 'unreachable';
  changes: PartChange[];
}

/** Shorter ones are numbers without bytes of their own. */
const MIN_LONG_CODING = 8;
const isLongCoding = (coding: string) => coding.length >= MIN_LONG_CODING && coding.length % 2 === 0 && /^[0-9A-F]+$/i.test(coding);

const bytesOf = (coding: string) => (coding.match(/../g) ?? []).map((byte) => parseInt(byte, 16));
const hex = (byte: number) => byte.toString(16).toUpperCase().padStart(2, '0');

/** "Byte 9: 08 → 05 (Bit 0 an, Bit 3 aus)", bytes counted from 0 on and bits from the right as in VCDS. */
export function changedBytes(from: string, to: string): string[] {
  if (from.length !== to.length || !isLongCoding(from) || !isLongCoding(to)) return [];
  const after = bytesOf(to);
  return bytesOf(from).flatMap((old, i) => {
    const now = after[i]!;
    if (old === now) return [];
    const bits = [0, 1, 2, 3, 4, 5, 6, 7].filter((bit) => ((old ^ now) >> bit) & 1).map((bit) => `Bit ${bit} ${(now >> bit) & 1 ? 'an' : 'aus'}`);
    return [`Byte ${i}: ${hex(old)} → ${hex(now)} (${bits.join(', ')})`];
  });
}

const PART_FIELDS = [
  ['coding', 'Codierung'],
  ['component', 'Bauteil und Software'],
  ['partNumber', 'Teilenummer'],
] as const;

const isEmpty = (part: CodedPart) => part.partNumber === null && part.component === null && part.coding === null;

function diffSubsystem(number: number, before: ControlUnit, after: ControlUnit): PartChange[] {
  const find = (unit: ControlUnit) => unit.subsystems.find((s) => s.number === number);
  const label = `Untergerät ${number}`;
  const [from, to] = [find(before), find(after)];
  if (from && to) return diffPart(from, to, `${label}, `);
  const describe = (part: CodedPart | undefined) => part && ([part.partNumber, part.component, part.coding].filter(Boolean).join(' · ') || null);
  return [{ field: label, from: describe(from) ?? null, to: describe(to) ?? null, bytes: [] }];
}

function diffPart(before: CodedPart, after: CodedPart, prefix = ''): PartChange[] {
  return PART_FIELDS.flatMap(([field, label]) => {
    const from = before[field];
    const to = after[field];
    if (from === to) return [];
    return [{ field: `${prefix}${label}`, from, to, bytes: from && to && field === 'coding' ? changedBytes(from, to) : [] }];
  });
}

/** What is different in `after`, by address. */
export function diffUnits(before: ControlUnit[], after: ControlUnit[]): UnitChange[] {
  const old = new Map(before.map((unit) => [unit.address, unit]));
  const current = new Set(after.map((unit) => unit.address));
  const result: UnitChange[] = [];
  for (const unit of after) {
    const { address, name } = unit;
    const previous = old.get(address);
    if (!previous) result.push({ address, name, kind: 'added', changes: [] });
    else if (isEmpty(previous)) continue;
    else if (isEmpty(unit)) result.push({ address, name, kind: 'unreachable', changes: [] });
    else {
      const numbers = [...new Set([...previous.subsystems, ...unit.subsystems].map((s) => s.number))].sort((a, b) => a - b);
      const changes = [...diffPart(previous, unit), ...numbers.flatMap((n) => diffSubsystem(n, previous, unit))];
      if (changes.length > 0) result.push({ address, name, kind: 'changed', changes });
    }
  }
  for (const { address, name } of before) if (!current.has(address)) result.push({ address, name, kind: 'removed', changes: [] });
  return result.sort((a, b) => a.address.localeCompare(b.address));
}

export const scanTitle = (scan: CodingScan) => `Auto-Scan vom ${formatDate(scan.scannedAt ?? scan.createdAt)}`;

export const describeScan = (scan: CodingScan, versions: VersionSummary[] | undefined) =>
  [versionLabel(versions, scan.versionId), scan.mileageKm !== null && `${formatNumber(scan.mileageKm)} km`, `${scan.units.length} Steuergeräte`].filter(Boolean).join(' · ');
