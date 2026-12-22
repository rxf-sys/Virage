import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackup } from './backup.js';
import { DEFAULT_MIGRATIONS_DIR } from './config.js';
import { openDatabase } from './db/client.js';
import { restoreBackup } from './restore.js';
import { createZip } from './zip.js';

const now = new Date('2026-12-20T12:00:00');
let dir: string;
let dataDir: string;
let archive: string;

const openData = () => openDatabase(path.join(dataDir, 'virage.db'), DEFAULT_MIGRATIONS_DIR);
const upload = () => path.join(dataDir, 'uploads', 'v1', 'photo.jpg');
const restore = () => restoreBackup(archive, dataDir, DEFAULT_MIGRATIONS_DIR, now);

function addVehicle(model: string) {
  const { sqlite } = openData();
  sqlite.prepare("INSERT INTO vehicles (id, make, model) VALUES (?, 'VW', ?)").run(model, model);
  sqlite.close();
}

function models() {
  const { sqlite } = openData();
  const rows = sqlite.prepare('SELECT model FROM vehicles ORDER BY model').all() as { model: string }[];
  sqlite.close();
  return rows.map((row) => row.model);
}

async function writeBackup() {
  const { sqlite } = openData();
  fs.writeFileSync(archive, await buffer(createBackup({ sqlite, uploadsDir: path.join(dataDir, 'uploads'), backupsDir: path.join(dir, 'tmp') })));
  sqlite.close();
}

async function writeArchive(files: Record<string, string | Buffer>) {
  const entries = Object.entries(files).map(([name, content]) => ({ name, modified: now, size: content.length, content: [Buffer.from(content)] }));
  fs.writeFileSync(archive, await buffer(createZip(entries)));
}

const manifest = JSON.stringify({ app: 'virage', createdAt: '2026-12-01T00:00:00.000Z' });

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-restore-'));
  dataDir = path.join(dir, 'data');
  archive = path.join(dir, 'backup.zip');
  addVehicle('Golf');
  fs.mkdirSync(path.dirname(upload()), { recursive: true });
  fs.writeFileSync(upload(), 'original photo');
  await writeBackup();
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('restoreBackup', () => {
  it('brings back database and uploads and keeps the replaced data', async () => {
    addVehicle('Polo');
    fs.writeFileSync(upload(), 'changed photo');

    const result = await restore();
    expect(models()).toEqual(['Golf']);
    expect(fs.readFileSync(upload(), 'utf8')).toBe('original photo');
    expect(result).toMatchObject({ uploads: 1, previousData: path.join(dataDir, 'before-restore-2026-12-20-120000') });
    expect(fs.readFileSync(path.join(result.previousData!, 'uploads', 'v1', 'photo.jpg'), 'utf8')).toBe('changed photo');
    const previous = new Database(path.join(result.previousData!, 'virage.db'), { readonly: true });
    expect(previous.prepare('SELECT count(*) AS n FROM vehicles').get()).toEqual({ n: 2 });
    previous.close();
    expect(fs.readdirSync(dataDir).filter((name) => name.startsWith('.restore'))).toEqual([]);
  });

  it('works on an empty data directory', async () => {
    dataDir = path.join(dir, 'new');
    expect((await restore()).previousData).toBeUndefined();
    expect(models()).toEqual(['Golf']);
    expect(fs.existsSync(upload())).toBe(true);
  });

  it('replaces a damaged database', async () => {
    fs.writeFileSync(path.join(dataDir, 'virage.db'), 'x'.repeat(8192));
    await restore();
    expect(models()).toEqual(['Golf']);
  });

  it('refuses while the server has the database open', async () => {
    const { sqlite } = openData();
    await expect(restore()).rejects.toThrow('stop the server');
    sqlite.close();
    expect(models()).toEqual(['Golf']);
  });

  describe('leaves the data untouched when the archive', () => {
    const database = () => fs.readFileSync(path.join(dataDir, 'virage.db'));

    it.each<[string, string, () => Promise<void>]>([
      ['is not from Virage', 'not a Virage backup', () => writeArchive({ 'readme.txt': 'hello' })],
      ['has another manifest', 'not a Virage backup', () => writeArchive({ 'virage.db': database(), 'backup.json': '{"app":"other"}' })],
      ['points outside the data directory', 'unexpected file', () => writeArchive({ 'virage.db': database(), 'backup.json': manifest, 'uploads/../../evil': 'x' })],
      ['contains a damaged database', 'not a database', () => writeArchive({ 'virage.db': 'x'.repeat(8192), 'backup.json': manifest })],
      ['is incomplete', 'incomplete', async () => fs.truncateSync(archive, fs.statSync(archive).size - 100)],
      [
        'was made by a newer version',
        'newer version',
        async () => {
          const file = path.join(dir, 'newer.db');
          fs.copyFileSync(path.join(dataDir, 'virage.db'), file);
          const db = new Database(file);
          db.prepare("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('future', 9999999999999)").run();
          db.pragma('journal_mode = DELETE');
          db.close();
          await writeArchive({ 'virage.db': fs.readFileSync(file), 'backup.json': manifest });
        },
      ],
    ])('%s', async (_name, message, prepare) => {
      await prepare();
      addVehicle('Polo');
      await expect(restore()).rejects.toThrow(message);
      expect(models()).toEqual(['Golf', 'Polo']);
      expect(fs.readFileSync(upload(), 'utf8')).toBe('original photo');
      expect(fs.readdirSync(dataDir).sort()).toEqual(['uploads', 'virage.db']);
      expect(fs.existsSync(path.join(dir, 'evil'))).toBe(false);
    });
  });
});
