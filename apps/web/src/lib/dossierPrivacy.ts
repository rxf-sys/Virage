import type { Dossier } from './queries';

const HIDDEN = '•••';

/** Where the owner may have typed the plate or VIN, or it is part of a file name. */
const TEXT_FIELDS = new Set(['notes', 'note', 'title', 'label', 'name', 'originalName', 'workshop', 'source', 'brand', 'partNumber']);

/** Finds a plate or VIN however its groups are separated: "B-GT 123", "b_gt_123", "BGT123". */
function patternFor(value: string | null): RegExp | undefined {
  const groups = value?.match(/[\p{L}\p{N}]+/gu);
  return groups ? new RegExp(`(?<![\\p{L}\\p{N}])${groups.join('[\\s\\-_.:]*')}(?![\\p{L}\\p{N}])`, 'giu') : undefined;
}

function replaceIn<T>(value: T, patterns: RegExp[], field = ''): T {
  if (typeof value === 'string') return (TEXT_FIELDS.has(field) ? patterns.reduce((text, pattern) => text.replace(pattern, HIDDEN), value as string) : value) as T;
  if (Array.isArray(value)) return value.map((entry) => replaceIn(entry, patterns)) as T;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, replaceIn(entry, patterns, key)])) as T;
}

/** The record without plate or VIN, also where they appear in texts and file names. */
export function hideInDossier(dossier: Dossier, { hidePlate, hideVin }: { hidePlate: boolean; hideVin: boolean }): Dossier {
  const { licensePlate, vin } = dossier.vehicle;
  const patterns = [hidePlate ? patternFor(licensePlate) : undefined, hideVin ? patternFor(vin) : undefined].filter((pattern) => pattern !== undefined);
  if (patterns.length === 0) return dossier;
  const shown = replaceIn(dossier, patterns);
  return { ...shown, vehicle: { ...shown.vehicle, licensePlate: hidePlate ? null : licensePlate, vin: hideVin ? null : vin } };
}
