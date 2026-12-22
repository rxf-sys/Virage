import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import Database from 'better-sqlite3';
import { DATABASE_ENTRY, MANIFEST_ENTRY, UPLOADS_PREFIX } from './backup.js';
import { lastAppliedMigration, newestMigration } from './db/client.js';
import { fileTimestamp } from './time.js';
import { ZipFile, type ZipFileEntry } from './zip.js';

export interface RestoreResult {
  createdAt: string;
  uploads: number;
  /** Folder with the replaced data; undefined when there was none. */
  previousData: string | undefined;
}

const DATABASE_FILES = [DATABASE_ENTRY, `${DATABASE_ENTRY}-wal`, `${DATABASE_ENTRY}-shm`];

const exists = (file: string) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

/** Upload paths must stay inside the uploads folder once unpacked. */
function isSafeUpload(name: string): boolean {
  if (!name.startsWith(UPLOADS_PREFIX) || /[\\\0]/.test(name)) return false;
  return name.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/** Fails while a server has the database open; its changes would otherwise be lost or mixed in. */
function assertNotInUse(file: string): void {
  const db = new Database(file, { timeout: 0 });
  try {
    // Leaving WAL mode needs exclusive access and folds pending changes into the main file.
    db.pragma('journal_mode = DELETE');
  } catch (error) {
    const code = error instanceof Database.SqliteError ? error.code : '';
    if (code.startsWith('SQLITE_BUSY') || code.startsWith('SQLITE_LOCKED')) {
      throw new Error('the database is in use: stop the server before restoring', { cause: error });
    }
    // A damaged database is a reason to restore, not to stop.
    if (!code.startsWith('SQLITE_CORRUPT') && !code.startsWith('SQLITE_NOTADB')) throw error;
  } finally {
    db.close();
  }
}

function checkDatabase(file: string, migrationsDir: string): void {
  const db = new Database(file);
  try {
    if (db.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('the database in the backup is damaged');
    const applied = lastAppliedMigration(db);
    if (applied === undefined) throw new Error('the backup does not contain a Virage database');
    if (applied > newestMigration(migrationsDir)) throw new Error('the backup was made by a newer version of Virage: update first');
  } finally {
    db.close();
  }
}

async function readManifest(zip: ZipFile, entry: ZipFileEntry): Promise<{ createdAt: string }> {
  const chunks: Buffer[] = [];
  for await (const chunk of await zip.read(entry)) chunks.push(chunk as Buffer);
  const manifest = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { app?: unknown; createdAt?: unknown };
  if (manifest.app !== 'virage' || typeof manifest.createdAt !== 'string') throw new Error('not a Virage backup');
  return { createdAt: manifest.createdAt };
}

/** Moves files one after the other; when one fails, those already moved go back. */
async function moveAll(moves: { from: string; to: string }[]): Promise<void> {
  const done: typeof moves = [];
  try {
    for (const move of moves) {
      await fs.rename(move.from, move.to);
      done.push(move);
    }
  } catch (error) {
    for (const { from, to } of done.reverse()) {
      await fs.rename(to, from).catch((cause: unknown) => {
        throw new Error(`could not move ${to} back to ${from}: do it by hand before starting the server`, { cause });
      });
    }
    throw error;
  }
}

/**
 * Replaces the data in `dataDir` with a backup. The archive is unpacked and checked completely
 * before anything changes, and the replaced data is kept in a `before-restore-…` folder.
 */
export async function restoreBackup(archive: string, dataDir: string, migrationsDir: string, now = new Date()): Promise<RestoreResult> {
  const zip = await ZipFile.open(archive);
  const staging = path.join(dataDir, `.restore-${fileTimestamp(now)}`);
  try {
    const database = zip.entries.find((entry) => entry.name === DATABASE_ENTRY);
    const manifestEntry = zip.entries.find((entry) => entry.name === MANIFEST_ENTRY);
    if (!database || !manifestEntry) throw new Error('not a Virage backup');
    const { createdAt } = await readManifest(zip, manifestEntry);
    const uploads = zip.entries.filter((entry) => entry !== database && entry !== manifestEntry);
    const unexpected = uploads.find((entry) => !isSafeUpload(entry.name));
    if (unexpected) throw new Error(`unexpected file in the backup: ${unexpected.name}`);

    const currentDatabase = path.join(dataDir, DATABASE_ENTRY);
    if (await exists(currentDatabase)) assertNotInUse(currentDatabase);

    await fs.mkdir(path.join(staging, UPLOADS_PREFIX), { recursive: true });
    for (const entry of [database, ...uploads]) {
      const target = path.join(staging, entry.name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await pipeline(await zip.read(entry), createWriteStream(target, { flags: 'wx' }));
    }
    checkDatabase(path.join(staging, DATABASE_ENTRY), migrationsDir);

    const previous = path.join(dataDir, `before-restore-${fileTimestamp(now)}`);
    const moves: { from: string; to: string }[] = [];
    for (const name of [...DATABASE_FILES, 'uploads']) {
      if (await exists(path.join(dataDir, name))) moves.push({ from: path.join(dataDir, name), to: path.join(previous, name) });
    }
    const replacesData = moves.length > 0;
    if (replacesData) await fs.mkdir(previous);
    for (const name of [DATABASE_ENTRY, 'uploads']) moves.push({ from: path.join(staging, name), to: path.join(dataDir, name) });
    try {
      await moveAll(moves);
    } catch (error) {
      if (replacesData) await fs.rmdir(previous);
      throw error;
    }
    return { createdAt, uploads: uploads.length, previousData: replacesData ? previous : undefined };
  } finally {
    await zip.close();
    await fs.rm(staging, { recursive: true, force: true });
  }
}
