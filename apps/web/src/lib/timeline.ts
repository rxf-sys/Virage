import { formatDate, formatKm } from './format';
import { formatWholeEuro } from './money';
import type { TimelineEntry } from './types';

const ROUNDING = 100;

/** A mileage that was not written down is only about right. */
export function describeMileage({ mileageKm, estimated }: Pick<TimelineEntry, 'mileageKm' | 'estimated'>): string | null {
  if (mileageKm === null) return null;
  return estimated ? `etwa ${formatKm(Math.round(mileageKm / ROUNDING) * ROUNDING)}` : formatKm(mileageKm);
}

/** Day and mileage of an entry. */
export const describePlace = (entry: Pick<TimelineEntry, 'date' | 'mileageKm' | 'estimated'>): string =>
  [formatDate(entry.date), describeMileage(entry)].filter(Boolean).join(', ');

/** How much is driven, as far as that is worth a number. */
export function describePace(kmPerMonth: number | null): string | null {
  const rounded = Math.round((kmPerMonth ?? 0) / 10) * 10;
  return rounded > 0 ? `${formatKm(rounded)} im Monat` : null;
}

export const sumOf = (entries: TimelineEntry[]) => entries.reduce((sum, { costCents }) => sum + (costCents ?? 0), 0);

/** Beyond that, one more is named as well as counted. */
const NAMED = 3;

/** Entries that are next to each other, oldest first, in one sentence. */
export function describeEntries(entries: TimelineEntry[]): string {
  const [first, last] = [describePlace(entries[0]!), describePlace(entries.at(-1)!)];
  const place = first === last ? first : `${formatDate(entries[0]!.date)} bis ${formatDate(entries.at(-1)!.date)}`;
  const named = entries.length > NAMED + 1 ? entries.slice(0, NAMED) : entries;
  const titles = named.map(({ title }) => title).join(', ') + (named.length < entries.length ? ` und ${entries.length - NAMED} mehr` : '');
  const cents = sumOf(entries);
  return `${place}: ${titles}${cents > 0 ? `, ${formatWholeEuro(cents)}` : ''}`;
}
