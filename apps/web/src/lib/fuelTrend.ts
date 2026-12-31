import type { FuelInterval, FuelLog, VersionSummary } from './types';

/** The way from one full tank to the next, with the fill it ends at. */
export interface FuelPoint extends FuelInterval {
  date: string;
  mileageKm: number;
  station: string | null;
}

/** Oldest first. */
export function fuelPoints({ entries, stats }: FuelLog): FuelPoint[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return stats.intervals
    .flatMap((interval) => {
      const entry = byId.get(interval.entryId);
      return entry ? [{ ...interval, date: entry.date, mileageKm: entry.mileageKm, station: entry.station }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

interface Measure {
  label: string;
  unit: string;
  decimals: number;
  /** Two sums whose ratio is the value, so that it can be taken over any number of fills. */
  parts: (point: FuelPoint) => [number, number];
}

export type FuelMeasure = 'consumption' | 'price' | 'cost';

export const FUEL_MEASURES: Record<FuelMeasure, Measure> = {
  consumption: { label: 'Verbrauch', unit: 'l/100 km', decimals: 1, parts: (p) => [p.volumeMl / 10, p.distanceKm] },
  price: { label: 'Literpreis', unit: '€ je Liter', decimals: 2, parts: (p) => [p.totalCents * 10, p.volumeMl] },
  cost: { label: 'Kosten je 100 km', unit: '€ je 100 km', decimals: 2, parts: (p) => [p.totalCents, p.distanceKm] },
};

/** Without the unit. */
export function formatMeasure(value: number, measure: FuelMeasure): string {
  const { decimals } = FUEL_MEASURES[measure];
  return value.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Over all of these fills together, so that a long way counts more than a short one. */
export function meanOf(points: FuelPoint[], measure: FuelMeasure): number {
  const sums = points.map(FUEL_MEASURES[measure].parts);
  const sum = (index: 0 | 1) => sums.reduce((total, pair) => total + pair[index], 0);
  return sum(0) / sum(1);
}

const NEIGHBOURS = 2;

/** Every value evened out with its neighbours, because one fill is never exactly as full as another. */
export const trendOf = (points: FuelPoint[], measure: FuelMeasure): number[] =>
  points.map((_, i) => meanOf(points.slice(Math.max(0, i - NEIGHBOURS), i + NEIGHBOURS + 1), measure));

interface Phase {
  /** Of the version; 0 before the first one. */
  number: number;
  label: string;
  points: FuelPoint[];
}

/** Fewer say more about the way than about the car. */
const MIN_FILLS = 3;

/** The fills with the present build and with the one before it; null if one of them was not driven long enough. */
export function beforeAndAfter(points: FuelPoint[], versions: VersionSummary[]): { since: string; before: Phase; after: Phase } | null {
  const starts = versions.map(({ label, since, number }) => ({ label, since: since ?? '', number }));
  if (!starts.some(({ since }) => since === '')) starts.push({ label: 'Vorher', since: '', number: 0 });
  starts.sort((a, b) => a.since.localeCompare(b.since) || a.number - b.number);
  const phases = starts
    .map(({ number, label, since }, i) => {
      const end = starts[i + 1]?.since;
      return { number, label, since, points: points.filter(({ date }) => date >= since && (end === undefined || date < end)) };
    })
    .filter((phase) => phase.points.length >= MIN_FILLS);
  const [before, after] = phases.slice(-2);
  return before && after ? { since: after.since, before, after } : null;
}
