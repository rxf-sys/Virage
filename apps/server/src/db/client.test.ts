import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR } from '../config.js';
import { openDatabase } from './client.js';

let dir: string;
let file: string;
let backupsDir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-db-'));
  file = path.join(dir, 'virage.db');
  backupsDir = path.join(dir, 'backups');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const copies = () => (fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir) : []);

/** Migrations as an older version shipped them: all but the newest. */
function olderMigrations(): string {
  const older = path.join(dir, 'older');
  fs.cpSync(DEFAULT_MIGRATIONS_DIR, older, { recursive: true });
  const journalFile = path.join(older, 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(journalFile, 'utf8')) as { entries: unknown[] };
  journal.entries.pop();
  fs.writeFileSync(journalFile, JSON.stringify(journal));
  return older;
}

describe('openDatabase', () => {
  it('copies an existing database before migrating it', () => {
    const old = openDatabase(file, olderMigrations(), backupsDir);
    old.sqlite.prepare("INSERT INTO vehicles (id, make, model) VALUES ('v1', 'VW', 'Golf')").run();
    old.sqlite.close();
    expect(copies()).toEqual([]);

    const { sqlite } = openDatabase(file, DEFAULT_MIGRATIONS_DIR, backupsDir);
    expect(copies()).toEqual([expect.stringMatching(/^virage-before-migration-\d{4}-\d{2}-\d{2}-\d{6}\.db$/)]);
    const applied = (db: Database.Database) => db.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get() as { n: number };
    const copy = new Database(path.join(backupsDir, copies()[0]!), { readonly: true });
    expect(copy.prepare('SELECT model FROM vehicles').all()).toEqual([{ model: 'Golf' }]);
    expect(applied(copy).n).toBe(applied(sqlite).n - 1);
    copy.close();
    sqlite.close();
  });

  it('makes no copy of a new or up-to-date database', () => {
    for (let i = 0; i < 2; i++) openDatabase(file, DEFAULT_MIGRATIONS_DIR, backupsDir).sqlite.close();
    expect(copies()).toEqual([]);
  });

  it('keeps the five newest copies', () => {
    openDatabase(file, olderMigrations(), backupsDir).sqlite.close();
    fs.mkdirSync(backupsDir);
    for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(backupsDir, `virage-before-migration-2025-01-0${i}-000000.db`), '');
    openDatabase(file, DEFAULT_MIGRATIONS_DIR, backupsDir).sqlite.close();
    expect(copies()).toHaveLength(5);
    expect(copies()).not.toContain('virage-before-migration-2025-01-02-000000.db');
  });
});
