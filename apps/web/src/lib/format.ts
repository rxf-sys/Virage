import { dayOf, localIso } from '@virage/shared';

const numberFormat = new Intl.NumberFormat('de-DE');

export const formatNumber = (value: number) => numberFormat.format(value);

/** kW to metric horsepower (PS), rounded. */
export const kwToPs = (kw: number) => Math.round(kw * 1.35962);

/** ISO date (YYYY-MM-DD) or timestamp to TT.MM.JJJJ. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '–';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayOf(iso));
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

/** Timestamp to TT.MM.JJJJ HH:MM. */
export const formatDateTime = (iso: string): string => `${formatDate(iso)} ${localIso(new Date(iso)).slice(11, 16)}`;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

/** Without the make, where the owner knows it. */
export const vehicleName = (v: { model: string; variant: string | null }) => [v.model, v.variant].filter(Boolean).join(' ');

export const vehicleTitle = (v: { make: string; model: string; variant: string | null }) => `${v.make} ${vehicleName(v)}`;

/**
 * Parses a non-negative whole number, allowing German thousands separators ("98.420").
 * Returns null for blank input and undefined when the input is not a whole number.
 */
export function parseInteger(input: string): number | null | undefined {
  const raw = input.trim().replace(/\./g, '').replace(/\s/g, '');
  if (raw === '') return null;
  return /^\d+$/.test(raw) ? Number(raw) : undefined;
}
