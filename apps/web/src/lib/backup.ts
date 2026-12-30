import { dayOf, localIso, todayIso } from '@virage/shared';
import { formatDate } from './format';

/** "heute um 03:00", "gestern um 03:00" or "am 27.12.2026". */
export function describeBackupTime(iso: string): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const time = localIso(new Date(iso)).slice(11, 16);
  if (dayOf(iso) === todayIso()) return `heute um ${time}`;
  if (dayOf(iso) === todayIso(yesterday)) return `gestern um ${time}`;
  return `am ${formatDate(iso)}`;
}

export const countBackups = (count: number) => `${count}\u00a0${count === 1 ? 'Sicherung' : 'Sicherungen'} vorhanden`;
