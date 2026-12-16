const numberFormat = new Intl.NumberFormat('de-DE');

export const formatNumber = (value: number) => numberFormat.format(value);

/** kW to metric horsepower (PS), rounded. */
export const kwToPs = (kw: number) => Math.round(kw * 1.35962);

/** ISO date (YYYY-MM-DD) to TT.MM.JJJJ. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '–';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

export const vehicleTitle = (v: { make: string; model: string; variant: string | null }) =>
  [v.make, v.model, v.variant].filter(Boolean).join(' ');
