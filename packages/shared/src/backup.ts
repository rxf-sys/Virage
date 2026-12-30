import type { BackupFolder, BackupProblem, BackupStatus } from './types.js';

const PROBLEMS: Record<BackupProblem, string> = {
  diskFull: 'Auf dem Datenträger ist zu wenig Platz.',
  notWritable: 'Der Ordner lässt sich nicht beschreiben.',
  unreachable: 'Der Ordner ist nicht erreichbar.',
  stuck: 'Sie war nach einer Stunde noch nicht fertig.',
  other: 'Den Grund nennt das Log des Servers.',
};

const formatDay = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Why backups into a folder fail, and how old the newest one is if that is known; undefined while they work. */
export function describeBackupFailure(kind: keyof BackupStatus, { failure, newestAt }: BackupFolder): string | undefined {
  if (!failure) return undefined;
  const newest = newestAt && `Letzte ${kind === 'daily' ? 'Sicherung' : 'Kopie'} am ${formatDay(newestAt)}.`;
  return [PROBLEMS[failure.problem], newest].filter(Boolean).join(' ');
}

export interface BackupAlert {
  title: string;
  text: string;
  since: string;
}

/** What to tell the user about failing backups; undefined while everything works. */
export function backupAlert({ daily, copy }: BackupStatus): BackupAlert | undefined {
  if (daily?.failure) return { title: 'Sicherung fehlgeschlagen', text: describeBackupFailure('daily', daily)!, since: daily.failure.since };
  if (copy?.failure) return { title: 'Kopie der Sicherung fehlgeschlagen', text: describeBackupFailure('copy', copy)!, since: copy.failure.since };
  return undefined;
}
