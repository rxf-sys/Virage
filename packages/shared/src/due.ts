import type { DueInfo } from './types.js';

/** Within these days or kilometres something is due soon. */
export const SOON_DAYS = 30;
export const SOON_KM = 1000;

const formatNumber = (value: number) => value.toLocaleString('de-DE');

/** Short German description of when something is due, e.g. "in 12 Tagen · noch 800 km". */
export function describeDue(due: DueInfo): string {
  if (due.status === 'done') return 'Erledigt';
  if (due.status === 'unknown') return 'Noch kein Fälligkeitsdatum. Trage ein, wann es zuletzt gemacht wurde.';
  const parts: string[] = [];
  if (due.daysLeft !== null) {
    const d = due.daysLeft;
    if (d < 0) parts.push(`seit ${formatNumber(-d)} ${-d === 1 ? 'Tag' : 'Tagen'} überfällig`);
    else if (d === 0) parts.push('heute fällig');
    else if (d === 1) parts.push('morgen fällig');
    else parts.push(`in ${formatNumber(d)} Tagen`);
  }
  if (due.kmLeft !== null) {
    const km = due.kmLeft;
    parts.push(km < 0 ? `${formatNumber(-km)} km drüber` : `noch ${formatNumber(km)} km`);
  } else if (due.nextKm !== null) {
    parts.push(`bei ${formatNumber(due.nextKm)} km`);
  }
  return parts.join(' · ');
}
