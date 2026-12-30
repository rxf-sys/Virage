import { describe, expect, it } from 'vitest';
import { backupAlert } from './backup.js';
import type { BackupFolder, BackupProblem } from './types.js';

const fine: BackupFolder = { newestAt: '2027-01-04T12:00:00.000Z', count: 7, failure: null };
const failing = (problem: BackupProblem, folder: Partial<BackupFolder> = {}): BackupFolder => ({
  ...fine,
  failure: { since: '2027-01-05T02:00:00.000Z', problem },
  ...folder,
});

describe('backupAlert', () => {
  it('is quiet while backups work or are turned off', () => {
    expect(backupAlert({ daily: fine, copy: { ...fine, sameDisk: true } })).toBeUndefined();
    expect(backupAlert({ daily: null, copy: null })).toBeUndefined();
  });

  it('says what fails, why, and how old the newest one is', () => {
    expect(backupAlert({ daily: failing('diskFull'), copy: null })).toEqual({
      title: 'Sicherung fehlgeschlagen',
      text: 'Auf dem Datenträger ist zu wenig Platz. Letzte Sicherung am 04.01.2027.',
      since: '2027-01-05T02:00:00.000Z',
    });
    expect(backupAlert({ daily: fine, copy: { ...failing('stuck'), sameDisk: false } })).toMatchObject({
      title: 'Kopie der Sicherung fehlgeschlagen',
      text: 'Sie war nach einer Stunde noch nicht fertig. Letzte Kopie am 04.01.2027.',
    });
  });

  it('does not claim that there are no backups in a folder it cannot look into', () => {
    expect(backupAlert({ daily: failing('unreachable', { newestAt: null, count: 0 }), copy: null })?.text).toBe('Der Ordner ist nicht erreichbar.');
  });

  it('puts the daily backup before its copy', () => {
    expect(backupAlert({ daily: failing('other'), copy: { ...failing('unreachable'), sameDisk: false } })?.title).toBe('Sicherung fehlgeschlagen');
  });
});
