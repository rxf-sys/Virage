import type { DueInfo, DueStatus } from '@virage/shared';
import type { ReminderRow } from './db/schema.js';

/** Thresholds for "soon": within this many days or kilometres. */
export const SOON_DAYS = 30;
export const SOON_KM = 1000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const parseDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return { y: y!, m: m!, d: d! };
};

const toIso = (y: number, m: number, d: number) =>
  `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Adds calendar months; the day is clamped to the target month's length (31.01. + 1 → 28./29.02.). */
export function addMonths(iso: string, months: number): string {
  const { y, m, d } = parseDate(iso);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return toIso(year, month, Math.min(d, lastDay));
}

/** Whole days from `from` to `to` (both ISO dates); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const a = parseDate(from);
  const b = parseDate(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / MS_PER_DAY);
}

type ReminderTiming = Pick<
  ReminderRow,
  'intervalMonths' | 'intervalKm' | 'lastDoneDate' | 'lastDoneKm' | 'dueDate' | 'dueKm'
>;

/**
 * When a reminder is next due, by date and by mileage, and how urgent it is.
 * With an interval the next due point counts from the last time it was done; fixed due values only apply
 * until the task was done once. Whichever of date or mileage comes first decides the status.
 */
export function computeDue(reminder: ReminderTiming, currentKm: number | null, today: string): DueInfo {
  const { intervalMonths, intervalKm, lastDoneDate, lastDoneKm, dueDate, dueKm } = reminder;
  const done = lastDoneDate !== null || lastDoneKm !== null;

  let nextDate: string | null;
  if (intervalMonths && lastDoneDate) nextDate = addMonths(lastDoneDate, intervalMonths);
  else nextDate = done ? null : dueDate;

  let nextKm: number | null;
  if (intervalKm && lastDoneKm !== null) nextKm = lastDoneKm + intervalKm;
  else nextKm = done ? null : dueKm;

  // An interval without a starting point: due from the fixed value if given, otherwise unknown.
  if (nextDate === null && intervalMonths && !lastDoneDate) nextDate = dueDate;
  if (nextKm === null && intervalKm && lastDoneKm === null) nextKm = dueKm;

  const daysLeft = nextDate ? daysBetween(today, nextDate) : null;
  const kmLeft = nextKm !== null && currentKm !== null ? nextKm - currentKm : null;

  let status: DueStatus;
  if (nextDate === null && nextKm === null) status = done ? 'done' : 'unknown';
  else if ((daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0)) status = 'overdue';
  else if ((daysLeft !== null && daysLeft <= SOON_DAYS) || (kmLeft !== null && kmLeft <= SOON_KM)) status = 'soon';
  else status = 'ok';

  return { nextDate, nextKm, daysLeft, kmLeft, status };
}

/** Due status of a document that is valid up to and including a date. */
export const expiryDue = (expiresOn: string, today: string): DueInfo =>
  computeDue({ intervalMonths: null, intervalKm: null, lastDoneDate: null, lastDoneKm: null, dueDate: expiresOn, dueKm: null }, null, today);

const URGENCY: Record<DueStatus, number> = { overdue: 0, soon: 1, ok: 2, unknown: 3, done: 4 };

/** Sorts by status, then by the nearest due date. */
export function compareDue(a: DueInfo, b: DueInfo): number {
  const byStatus = URGENCY[a.status] - URGENCY[b.status];
  if (byStatus !== 0) return byStatus;
  return (a.daysLeft ?? Number.POSITIVE_INFINITY) - (b.daysLeft ?? Number.POSITIVE_INFINITY);
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
