import fs from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BackupFolder, BackupProblem, BackupStatus } from '@virage/shared';
import { type BackupSource, copyAutoBackup, listAutoBackups, removePartialBackups, runAutoBackup } from './backup.js';
import type { Orm } from './db/client.js';
import { readSetting, removeSetting, writeSetting } from './settings.js';
import { parseFileTimestamp } from './time.js';

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** A network drive that does not answer must not hold up the end of the server for longer. */
const STOP_TIMEOUT_MS = 2000;

const PROBLEMS: Partial<Record<string, BackupProblem>> = {
  ENOSPC: 'diskFull',
  EDQUOT: 'diskFull',
  SQLITE_FULL: 'diskFull',
  EACCES: 'notWritable',
  EPERM: 'notWritable',
  EROFS: 'notWritable',
  SQLITE_CANTOPEN: 'notWritable',
  SQLITE_READONLY: 'notWritable',
  ENOENT: 'unreachable',
  ENODEV: 'unreachable',
  ENOTCONN: 'unreachable',
  EHOSTDOWN: 'unreachable',
  EHOSTUNREACH: 'unreachable',
  ETIMEDOUT: 'unreachable',
  ESTALE: 'unreachable',
  EIO: 'unreachable',
};
const problemOf = (error: unknown): BackupProblem => PROBLEMS[(error as NodeJS.ErrnoException).code ?? ''] ?? 'other';

export interface BackupLog {
  info: (details: object, message: string) => void;
  error: (details: object, message: string) => void;
}

export interface AutoBackupOptions {
  orm: Orm;
  source: BackupSource;
  /** Number of daily backups to keep; 0 turns them off. */
  keep: number;
  /** Second folder that gets every backup as well. */
  copyDir: string | undefined;
  /** Hears after every check how the backups are doing. */
  onChecked?: (status: BackupStatus) => Promise<unknown>;
}

export interface AutoBackup {
  status: () => BackupStatus;
  /** Checks right away and then once an hour, which also catches up after downtime. */
  start: (log: BackupLog) => Promise<void>;
  /** Ends the checks and cancels a running backup. */
  stop: () => Promise<void>;
}

type Place = 'daily' | 'copy';
type Found = Pick<BackupFolder, 'newestAt' | 'count'>;

async function look(dir: string): Promise<Found> {
  const names = await listAutoBackups(dir);
  return { newestAt: parseFileTimestamp(names.at(-1) ?? '')?.toISOString() ?? null, count: names.length };
}

/** Makes the daily backup in the background, copies it to a second folder and knows how both are doing. */
export function createAutoBackup({ orm, source, keep, copyDir, onChecked }: AutoBackupOptions): AutoBackup {
  const abort = new AbortController();
  const checks = new Set<Promise<void>>();
  /** When the work on a folder began that is not done yet. */
  const running = new Map<Place, number>();
  // Kept in the database, so that a restart does not hide a failure.
  const failures = JSON.parse(readSetting(orm, 'backupFailures') ?? '{}') as Partial<Record<Place, BackupFolder['failure']>>;
  let daily: Found = { newestAt: null, count: 0 };
  let copy: Found & { sameDisk: boolean } = { ...daily, sameDisk: false };
  let timer: NodeJS.Timeout | undefined;

  function report(place: Place, problem: BackupProblem | null, log: BackupLog) {
    const known = failures[place];
    if ((known?.problem ?? null) === problem) return;
    failures[place] = problem && { since: known?.since ?? new Date().toISOString(), problem };
    try {
      if (failures.daily || failures.copy) writeSetting(orm, 'backupFailures', JSON.stringify(failures));
      else removeSetting(orm, 'backupFailures');
    } catch (error) {
      // A disk that is full for the database as well must not keep the user from hearing about the backups.
      log.error({ err: error }, 'state of the backups could not be saved');
    }
  }

  /** One at a time for each folder, so that a network drive that hangs does not hold up the daily backup. */
  async function run(place: Place, log: BackupLog, work: () => Promise<void>): Promise<void> {
    const startedAt = running.get(place);
    if (startedAt !== undefined) {
      if (Date.now() - startedAt >= CHECK_INTERVAL_MS) report(place, 'stuck', log);
      return;
    }
    running.set(place, Date.now());
    try {
      await work();
      report(place, null, log);
    } catch (error) {
      if (abort.signal.aborted) return;
      log.error({ err: error, place }, 'automatic backup failed');
      report(place, problemOf(error), log);
    } finally {
      running.delete(place);
    }
  }

  async function check(log: BackupLog) {
    await run('daily', log, async () => {
      const name = await runAutoBackup(source, keep, new Date(), abort.signal);
      if (name) log.info({ name }, 'automatic backup written');
      daily = await look(source.backupsDir);
    });
    if (copyDir !== undefined && !abort.signal.aborted) {
      await run('copy', log, async () => {
        const name = await copyAutoBackup(source.backupsDir, copyDir, keep, abort.signal);
        if (name) log.info({ name }, 'automatic backup copied');
        const [original, second] = await Promise.all([fs.stat(source.backupsDir), fs.stat(copyDir)]);
        copy = { ...(await look(copyDir)), sameDisk: original.dev === second.dev };
      });
    }
    if (!abort.signal.aborted) await onChecked?.(status());
  }

  const status = (): BackupStatus => ({
    daily: keep === 0 ? null : { ...daily, failure: failures.daily ?? null },
    copy: keep === 0 || copyDir === undefined ? null : { ...copy, failure: failures.copy ?? null },
  });

  return {
    status,
    async start(log) {
      try {
        daily = await look(source.backupsDir);
        await removePartialBackups(source.backupsDir);
      } catch (error) {
        // The app works without this folder, and the check says what is wrong with it.
        log.error({ err: error }, 'backup folder is not usable');
      }
      if (keep === 0) return;
      const checkNow = () => {
        const done = check(log)
          .catch((error: unknown) => log.error({ err: error }, 'check of the backups failed'))
          .finally(() => checks.delete(done));
        checks.add(done);
      };
      checkNow();
      timer = setInterval(checkNow, CHECK_INTERVAL_MS);
    },
    async stop() {
      clearInterval(timer);
      abort.abort();
      await Promise.race([Promise.all(checks), sleep(STOP_TIMEOUT_MS, undefined, { ref: false })]);
    },
  };
}
