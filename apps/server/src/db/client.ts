import fs from 'node:fs';
import path from 'node:path';
import Database, { type RunResult } from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { fileTimestamp } from '../time.js';
import * as schema from './schema.js';

export type Sqlite = Database.Database;
export type Orm = BetterSQLite3Database<typeof schema>;
/** The ORM or an open transaction on it; query helpers accept either. */
export type Db = BaseSQLiteDatabase<'sync', RunResult, typeof schema>;

export interface DatabaseHandle {
  sqlite: Sqlite;
  orm: Orm;
}

const MIGRATION_COPY = /^virage-before-migration-.+\.db$/;
const MIGRATION_COPIES_KEPT = 5;

/** Timestamp of the last migration applied to a database; undefined for an empty one. */
export function lastAppliedMigration(sqlite: Sqlite): number | undefined {
  const table = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'").get();
  if (!table) return undefined;
  const row = sqlite.prepare('SELECT max(created_at) AS at FROM __drizzle_migrations').get() as { at: number | null };
  return row.at === null ? undefined : Number(row.at);
}

/** Timestamp of the newest migration this version ships with. */
export function newestMigration(migrationsDir: string): number {
  return Math.max(...readMigrationFiles({ migrationsFolder: migrationsDir }).map((migration) => migration.folderMillis));
}

/** Copies an existing database before migrations change it, so a failed upgrade can be undone. */
function copyBeforeMigration(sqlite: Sqlite, migrationsDir: string, backupsDir: string): void {
  const applied = lastAppliedMigration(sqlite);
  if (applied === undefined || applied >= newestMigration(migrationsDir)) return;
  fs.mkdirSync(backupsDir, { recursive: true });
  sqlite.prepare('VACUUM INTO ?').run(path.join(backupsDir, `virage-before-migration-${fileTimestamp(new Date())}.db`));
  const copies = fs.readdirSync(backupsDir).filter((name) => MIGRATION_COPY.test(name)).sort();
  for (const old of copies.slice(0, -MIGRATION_COPIES_KEPT)) fs.rmSync(path.join(backupsDir, old));
}

/**
 * Opens the SQLite database and applies pending migrations. Pass ':memory:' for tests.
 * With `backupsDir`, an existing database is copied there first when migrations are pending.
 */
export function openDatabase(file: string, migrationsDir: string, backupsDir?: string): DatabaseHandle {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  if (backupsDir) copyBeforeMigration(sqlite, migrationsDir, backupsDir);
  const orm = drizzle(sqlite, { schema });
  migrate(orm, { migrationsFolder: migrationsDir });
  return { sqlite, orm };
}

export function isDatabaseHealthy(sqlite: Sqlite): boolean {
  const row = sqlite.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
  return row?.ok === 1;
}
