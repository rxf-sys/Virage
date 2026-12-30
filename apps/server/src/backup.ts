import { createReadStream, createWriteStream } from 'node:fs';
import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Sqlite } from './db/client.js';
import { newId } from './ids.js';
import { fileTimestamp } from './time.js';
import { createZip, type ZipEntry } from './zip.js';

export const DATABASE_ENTRY = 'virage.db';
export const MANIFEST_ENTRY = 'backup.json';
export const UPLOADS_PREFIX = 'uploads/';

const TEMP_PREFIX = '.tmp-';
/** In a folder that others may use as well, so the name says whose file it is. */
const COPY_PREFIX = '.virage-copy-';
const AUTO_BACKUP = /^virage-auto-\d{4}-\d{2}-\d{2}-\d{6}\.zip$/;
/** Automatic backups are due once a day from this hour (server time). */
const DUE_HOUR = 3;
/** Space that must stay free on the disk after an automatic backup. */
const RESERVED_BYTES = 256 * 1024 * 1024;

export interface BackupSource {
  sqlite: Sqlite;
  uploadsDir: string;
  /** Automatic backups go here, as does the temporary database copy of a running backup. */
  backupsDir: string;
}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

async function listDir(dir: string, options: { recursive?: boolean } = {}): Promise<Dirent[]> {
  try {
    return await fs.readdir(dir, { ...options, withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

/** Every file below `dir`, relative to `dir`; empty when the folder does not exist yet. */
async function listFiles(dir: string): Promise<string[]> {
  const entries = await listDir(dir, { recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort();
}

/** Opens a file as archive entry; undefined when it was deleted in the meantime. */
async function openEntry(name: string, file: string, modified?: Date): Promise<{ entry: ZipEntry; close: () => Promise<void> } | undefined> {
  let handle;
  try {
    handle = await fs.open(file, 'r');
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
  const { size, mtime } = await handle.stat();
  const content = handle.createReadStream({ autoClose: false }) as AsyncIterable<Buffer>;
  return { entry: { name, size, modified: modified ?? mtime, content }, close: () => handle.close() };
}

/**
 * Full backup as a ZIP stream: a consistent copy of the database plus all uploads.
 * The layout mirrors DATA_DIR. The database is copied first, so every file it refers to
 * is still picked up afterwards unless it is deleted while the backup runs.
 */
export async function* createBackup({ sqlite, uploadsDir, backupsDir }: BackupSource, now = new Date()): AsyncGenerator<Buffer> {
  await fs.mkdir(backupsDir, { recursive: true });
  const databaseCopy = path.join(backupsDir, `${TEMP_PREFIX}${newId()}.db`);

  async function* entries(): AsyncGenerator<ZipEntry> {
    const database = await openEntry(DATABASE_ENTRY, databaseCopy, now);
    if (!database) throw new Error('database copy is missing');
    try {
      yield database.entry;
    } finally {
      await database.close();
    }
    let uploads = 0;
    for (const relative of await listFiles(uploadsDir)) {
      const name = UPLOADS_PREFIX + relative.split(path.sep).join('/');
      const upload = await openEntry(name, path.join(uploadsDir, relative));
      if (!upload) continue;
      try {
        yield upload.entry;
      } finally {
        await upload.close();
      }
      uploads += 1;
    }
    const manifest = Buffer.from(JSON.stringify({ app: 'virage', createdAt: now.toISOString(), uploads }, null, 2));
    yield { name: MANIFEST_ENTRY, modified: now, size: manifest.length, content: [manifest] };
  }

  try {
    await sqlite.backup(databaseCopy);
    yield* createZip(entries());
  } finally {
    await fs.rm(databaseCopy, { force: true });
  }
}

/** The most recent moment a daily backup became due. */
function lastDue(now: Date): Date {
  const due = new Date(now);
  due.setHours(DUE_HOUR, 0, 0, 0);
  if (due > now) due.setDate(due.getDate() - 1);
  return due;
}

const autoBackupsIn = (entries: Dirent[]): string[] =>
  entries
    .filter((entry) => entry.isFile() && AUTO_BACKUP.test(entry.name))
    .map((entry) => entry.name)
    .sort();

/** Names of the automatic backups in a folder, oldest first. */
export const listAutoBackups = async (dir: string): Promise<string[]> => autoBackupsIn(await listDir(dir));

/** Removes automatic backups beyond the newest `keep`. */
async function removeOld(dir: string, keep: number): Promise<void> {
  for (const old of (await listAutoBackups(dir)).slice(0, -keep)) await fs.rm(path.join(dir, old), { force: true });
}

/** Removes what is left over when the server was killed during a backup. */
export async function removePartialBackups(backupsDir: string): Promise<void> {
  for (const entry of await listDir(backupsDir)) {
    if (entry.name.startsWith(TEMP_PREFIX)) await fs.rm(path.join(backupsDir, entry.name), { force: true });
  }
}

async function requireSpace(dir: string, needed: number): Promise<void> {
  const disk = await fs.statfs(dir);
  const free = disk.bavail * disk.bsize;
  if (free < needed + RESERVED_BYTES) {
    throw Object.assign(new Error(`not enough disk space for a backup: ${free} bytes free, up to ${needed} needed`), { code: 'ENOSPC' });
  }
}

async function sourceSize({ sqlite, uploadsDir }: BackupSource): Promise<number> {
  const pages = sqlite.pragma('page_count', { simple: true }) as number;
  const pageSize = sqlite.pragma('page_size', { simple: true }) as number;
  // The database counts twice: as temporary copy and inside the archive.
  let total = 2 * pages * pageSize;
  for (const relative of await listFiles(uploadsDir)) {
    try {
      total += (await fs.stat(path.join(uploadsDir, relative))).size;
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }
  return total;
}

/** Writes today's backup if it is still missing, then removes automatic backups beyond `keep`. */
export async function runAutoBackup(source: BackupSource, keep: number, now = new Date(), signal?: AbortSignal): Promise<string | undefined> {
  const { backupsDir } = source;
  const newest = (await listAutoBackups(backupsDir)).at(-1);
  if (newest && newest >= `virage-auto-${fileTimestamp(lastDue(now))}.zip`) return undefined;

  await fs.mkdir(backupsDir, { recursive: true });
  await requireSpace(backupsDir, await sourceSize(source));

  const name = `virage-auto-${fileTimestamp(now)}.zip`;
  const partial = path.join(backupsDir, `${TEMP_PREFIX}${newId()}.zip`);
  try {
    await pipeline(Readable.from(createBackup(source, now)), createWriteStream(partial, { flush: true }), { signal });
    await fs.rename(partial, path.join(backupsDir, name));
  } catch (error) {
    await fs.rm(partial, { force: true });
    throw error;
  }

  await removeOld(backupsDir, keep);
  return name;
}

/**
 * Puts the newest automatic backup into a second folder if it is not there yet, and keeps as many there. The folder has
 * to exist: a missing one means that its disk or network drive is not there.
 */
export async function copyAutoBackup(backupsDir: string, copyDir: string, keep: number, signal?: AbortSignal): Promise<string | undefined> {
  const newest = (await listAutoBackups(backupsDir)).at(-1);
  const present = await fs.readdir(copyDir, { withFileTypes: true });
  if (newest === undefined || autoBackupsIn(present).includes(newest)) return undefined;
  for (const { name } of present) {
    if (name.startsWith(COPY_PREFIX)) await fs.rm(path.join(copyDir, name), { force: true });
  }

  const original = path.join(backupsDir, newest);
  await requireSpace(copyDir, (await fs.stat(original)).size);
  const partial = path.join(copyDir, `${COPY_PREFIX}${newId()}.zip`);
  try {
    await pipeline(createReadStream(original), createWriteStream(partial, { flush: true }), { signal });
    await fs.rename(partial, path.join(copyDir, newest));
  } catch (error) {
    await fs.rm(partial, { force: true });
    throw error;
  }
  await removeOld(copyDir, keep);
  return newest;
}
