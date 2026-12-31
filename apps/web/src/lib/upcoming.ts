import { SOON_DAYS, SOON_KM, type VehicleTag } from '@virage/shared';
import { formatDate, formatKm, formatMonth, vehicleTitle } from './format';
import { describeWhen, firstDueOn } from './maintenance';
import type { DocumentCategory, DueInfo, ExpiringDocument, Reminder, StoredFile, Vehicle } from './types';

/** Something that lies ahead of a car: a reminder, or a document that runs out. */
export interface Upcoming extends VehicleTag {
  key: string;
  vehicleId: string;
  title: string;
  /** When it was done last, or the name of the document. */
  note: string | null;
  due: DueInfo;
  expectedDate: string | null;
  reminder?: Reminder;
  document?: ExpiringDocument;
}

/** The documents of a car that run out some day. */
export const expiringOf = (vehicle: Vehicle, files: StoredFile[]): ExpiringDocument[] =>
  files.flatMap((file) => (file.due ? [{ ...file, due: file.due, vehicleLabel: vehicleTitle(vehicle), vehiclePlate: vehicle.licensePlate }] : []));

const EXPIRY_TITLES: Record<DocumentCategory, string> = {
  registration: 'Fahrzeugpapiere laufen ab',
  approval: 'Gutachten läuft ab',
  invoice: 'Rechnung läuft ab',
  inspection: 'Prüfbericht läuft ab',
  insurance: 'Versicherung endet',
  other: 'Dokument läuft ab',
};

function lastDone({ lastDoneDate, lastDoneKm }: Reminder): string | null {
  if (lastDoneDate === null && lastDoneKm === null) return null;
  return ['zuletzt', lastDoneDate && formatDate(lastDoneDate), lastDoneKm !== null && `bei ${formatKm(lastDoneKm)}`].filter(Boolean).join(' ');
}

const fromReminder = (reminder: Reminder): Upcoming => {
  const { id, vehicleId, vehicleLabel, vehiclePlate, title, due, expectedDate } = reminder;
  return { key: `reminder-${id}`, vehicleId, vehicleLabel, vehiclePlate, title, note: lastDone(reminder), due, expectedDate, reminder };
};

const fromDocument = (document: ExpiringDocument): Upcoming => {
  const { id, vehicleId, vehicleLabel, vehiclePlate, category, originalName, due } = document;
  return { key: `document-${id}`, vehicleId, vehicleLabel, vehiclePlate, title: EXPIRY_TITLES[category ?? 'other'], note: originalName, due, expectedDate: null, document };
};

/** What is due without anyone knowing the day comes before the days that are known if it is soon, else after them. */
function rankOf(upcoming: Upcoming): number {
  const { status } = upcoming.due;
  if (status === 'overdue') return 0;
  if (status === 'unknown') return 4;
  if (status === 'done') return 5;
  if (firstDueOn(upcoming) !== null) return 2;
  return status === 'soon' ? 1 : 3;
}

const NO_DAY = '9999';

/** Reminders and documents in the order in which they come up: first what is overdue, last what is done. */
export const upcomingOf = (reminders: Reminder[], documents: ExpiringDocument[]): Upcoming[] =>
  [...reminders.map(fromReminder), ...documents.map(fromDocument)].sort(
    (a, b) => rankOf(a) - rankOf(b) || (firstDueOn(a) ?? NO_DAY).localeCompare(firstDueOn(b) ?? NO_DAY),
  );

/** When it is due, in the words of the owner. */
export function describeUpcoming(upcoming: Upcoming): string {
  const when = describeWhen(upcoming);
  return upcoming.document ? when.replace('überfällig', 'abgelaufen').replace(' fällig', '') : when;
}

/** The same where there is little room: what is not soon has only its day, or the month in which it is expected. */
export function describeBriefly(upcoming: Upcoming): string {
  const { status, nextDate, nextKm } = upcoming.due;
  if (status !== 'ok') return describeUpcoming(upcoming);
  const day = firstDueOn(upcoming);
  if (day === null) return `bei ${formatKm(nextKm!)}`;
  return day === nextDate ? formatDate(day) : `etwa ${formatMonth(day)}`;
}

/** Whether it is due until a day, or soon by mileage. */
export function isNear(upcoming: Upcoming, until: string): boolean {
  const { status } = upcoming.due;
  if (status === 'overdue' || status === 'soon') return true;
  return status === 'ok' && (firstDueOn(upcoming) ?? NO_DAY) <= until;
}

/** What the button says that leads from the next items to all of them. */
export function describeAll(list: Upcoming[]): string {
  const last = list.reduce((day, upcoming) => maxOf(day, firstDueOn(upcoming) ?? ''), '');
  if (list.length === 1) return last ? `Ein Termin im ${formatMonth(last)}` : 'Ein Termin ohne Datum';
  return `Alle ${list.length} Termine${last ? ` bis ${formatMonth(last)}` : ''}`;
}

const maxOf = (a: string, b: string) => (a > b ? a : b);

const appointments = (count: number) => `${count} ${count === 1 ? 'Termin' : 'Termine'}`;

/** What needs attention, in two parts, because only the first one stands out. */
export function summarizeUpcoming(list: Upcoming[]): { overdue: string | null; soon: string | null } {
  const overdue = list.filter(({ due }) => due.status === 'overdue').length;
  const soon = list.filter(({ due }) => due.status === 'soon');
  const inDays = `in den nächsten ${SOON_DAYS} Tagen`;
  const inKm = `${inDays} oder ${formatKm(SOON_KM)}`;
  const period = soon.length > 0 && soon.every(({ due }) => due.daysLeft !== null && due.daysLeft <= SOON_DAYS) ? inDays : inKm;
  if (overdue > 0) return { overdue: `${appointments(overdue)} überfällig`, soon: soon.length > 0 ? `${soon.length} ${period}` : null };
  return { overdue: null, soon: `${soon.length > 0 ? appointments(soon.length) : 'Nichts'} ${period}` };
}
