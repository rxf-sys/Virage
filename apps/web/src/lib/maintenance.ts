import { describeDue, SOON_DAYS, SOON_KM } from '@virage/shared';
import { formatDate, formatKm, formatMonth, formatNumber } from './format';
import { formatEuro } from './money';
import type { Reminder, ReminderCreate, ServiceEntry, ServiceType } from './types';

export { describeDue };

export interface ReminderPreset {
  type: ServiceType;
  title: string;
  intervalMonths: number | null;
  intervalKm: number | null;
}

/**
 * Typical VW group intervals as a starting point. They differ by engine, gearbox and service regime
 * (fixed vs. LongLife), so the form shows them as editable suggestions.
 */
export const REMINDER_PRESETS: ReminderPreset[] = [
  { type: 'oil', title: 'Ölwechsel (Festintervall)', intervalMonths: 12, intervalKm: 15000 },
  { type: 'inspection', title: 'Inspektion', intervalMonths: 24, intervalKm: 30000 },
  { type: 'hu', title: 'HU / AU', intervalMonths: 24, intervalKm: null },
  { type: 'fluids', title: 'Bremsflüssigkeit', intervalMonths: 24, intervalKm: null },
  { type: 'gearbox', title: 'DSG-Ölwechsel', intervalMonths: null, intervalKm: 60000 },
  { type: 'haldex', title: 'Haldex-Ölwechsel', intervalMonths: 36, intervalKm: null },
  { type: 'sparkPlugs', title: 'Zündkerzen', intervalMonths: 72, intervalKm: 60000 },
];

export const presetToInput = (preset: ReminderPreset): Partial<ReminderCreate> => ({ ...preset });

export const DUE_LABELS: Record<Reminder['due']['status'], string> = {
  overdue: 'Überfällig',
  soon: 'Bald fällig',
  ok: 'Im Plan',
  done: 'Erledigt',
  unknown: 'Offen',
};

type Upcoming = Pick<Reminder, 'due' | 'expectedDate'>;

/** The day on which it is due by date or will be by mileage, whichever is earlier. */
export function firstDueOn({ due: { nextDate }, expectedDate }: Upcoming): string | null {
  return nextDate && expectedDate ? (nextDate < expectedDate ? nextDate : expectedDate) : (nextDate ?? expectedDate);
}

/** Beyond that, a date says more than a number of days. */
const COUNTED_DAYS = 99;

/** When something is due, in the words of the owner: only what comes first, the date or the mileage. */
export function describeWhen(upcoming: Upcoming): string {
  const { due, expectedDate } = upcoming;
  const { status, nextDate, nextKm, daysLeft, kmLeft } = due;
  if (status === 'done' || status === 'unknown') return describeDue(due);
  if (status === 'overdue') {
    const since: string[] = [];
    if (daysLeft !== null && daysLeft < 0) since.push(`${formatNumber(-daysLeft)} ${daysLeft === -1 ? 'Tag' : 'Tagen'}`);
    if (kmLeft !== null && kmLeft < 0) since.push(formatKm(-kmLeft));
    return `seit ${since.join(' und ')} überfällig`;
  }

  const lastKm = kmLeft !== null && kmLeft <= SOON_KM;
  const lastDays = daysLeft !== null && daysLeft <= SOON_DAYS;
  const mileageFirst = expectedDate !== null && nextDate !== null ? expectedDate < nextDate : lastKm && !lastDays;
  if (nextDate === null || daysLeft === null || mileageFirst) {
    const month = expectedDate && `etwa ${formatMonth(expectedDate)}`;
    const left = kmLeft !== null && `noch ${formatKm(kmLeft)}`;
    return (lastKm ? [left, month] : [`bei ${formatKm(nextKm!)}`, month ?? left]).filter(Boolean).join(', ');
  }

  if (daysLeft === 0) return 'heute fällig';
  if (daysLeft === 1) return 'morgen fällig';
  const day = daysLeft <= COUNTED_DAYS ? `in ${daysLeft} Tagen, ${formatDate(nextDate)}` : formatDate(nextDate);
  // Nobody knows yet what comes first.
  return nextKm !== null && expectedDate === null && lastKm === lastDays ? `${day} oder bei ${formatKm(nextKm)}` : day;
}

/** How much was done and what it has cost, as far as the prices are known. */
export function summarizeService(entries: Pick<ServiceEntry, 'costCents'>[]): string {
  const cents = entries.reduce((sum, { costCents }) => sum + (costCents ?? 0), 0);
  const count = entries.length === 1 ? '1 Eintrag' : `${entries.length} Einträge`;
  if (cents === 0) return `${count}.`;
  return `${count}, ${entries.length === 1 ? '' : 'zusammen '}${formatEuro(cents)}.`;
}
