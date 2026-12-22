import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BackupSource, createBackup, runAutoBackup, startAutoBackup } from './backup.js';
import { createTestContext, type TestContext } from './test/context.js';
import { readZip } from './test/zip.js';

let ctx: TestContext;
let source: BackupSource;

beforeEach(async () => {
  ctx = await createTestContext();
  source = { sqlite: ctx.db.sqlite, uploadsDir: ctx.uploadsDir, backupsDir: ctx.backupsDir };
});

afterEach(async () => {
  vi.restoreAllMocks();
  await ctx.close();
});

const stored = () => fs.readdirSync(ctx.backupsDir).sort();

describe('createBackup', () => {
  it('removes its temporary database copy when the download is cancelled', async () => {
    const backup = createBackup(source);
    await backup.next();
    expect(stored()).toHaveLength(1);
    await backup.return(undefined);
    expect(stored()).toEqual([]);
  });
});

describe('runAutoBackup', () => {
  it('writes one backup a day, due at 3 am', async () => {
    expect(await runAutoBackup(source, 7, new Date('2026-12-20T14:00:00'))).toBe('virage-auto-2026-12-20-140000.zip');
    expect(await runAutoBackup(source, 7, new Date('2026-12-20T23:00:00'))).toBeUndefined();
    expect(await runAutoBackup(source, 7, new Date('2026-12-21T02:59:59'))).toBeUndefined();
    expect(await runAutoBackup(source, 7, new Date('2026-12-21T03:00:00'))).toBe('virage-auto-2026-12-21-030000.zip');
    expect(await runAutoBackup(source, 7, new Date('2026-12-21T04:00:00'))).toBeUndefined();
    expect(stored()).toEqual(['virage-auto-2026-12-20-140000.zip', 'virage-auto-2026-12-21-030000.zip']);
    expect([...readZip(fs.readFileSync(path.join(ctx.backupsDir, stored()[0]!))).keys()]).toEqual(['virage.db', 'backup.json']);
  });

  it('keeps the newest backups and leaves other files alone', async () => {
    fs.mkdirSync(ctx.backupsDir);
    fs.writeFileSync(path.join(ctx.backupsDir, 'virage-backup-2020-01-01.zip'), 'copied here by hand');
    for (const day of [18, 19, 20, 21]) await runAutoBackup(source, 2, new Date(`2026-12-${day}T05:00:00`));
    expect(stored()).toEqual(['virage-auto-2026-12-20-050000.zip', 'virage-auto-2026-12-21-050000.zip', 'virage-backup-2020-01-01.zip']);
  });

  it('keeps old backups and leaves no partial file when it fails', async () => {
    await runAutoBackup(source, 1, new Date('2026-12-20T05:00:00'));
    vi.spyOn(ctx.db.sqlite, 'backup').mockRejectedValue(new Error('disk failure'));
    await expect(runAutoBackup(source, 1, new Date('2026-12-21T05:00:00'))).rejects.toThrow('disk failure');
    expect(stored()).toEqual(['virage-auto-2026-12-20-050000.zip']);
  });

  it('does not fill up the disk', async () => {
    const statfs = await fs.promises.statfs(ctx.dir);
    vi.spyOn(fs.promises, 'statfs').mockResolvedValue({ ...statfs, bavail: 1000, bsize: 4096 });
    await expect(runAutoBackup(source, 7)).rejects.toThrow('not enough disk space');
    expect(stored()).toEqual([]);
  });
});

describe('startAutoBackup', () => {
  const log = { info: vi.fn(), error: vi.fn() };

  it('cleans up after a crash and backs up right away when one is due', async () => {
    fs.mkdirSync(ctx.backupsDir);
    fs.writeFileSync(path.join(ctx.backupsDir, '.tmp-left-over.zip'), 'partial');
    const stop = await startAutoBackup(source, 7, log);
    await vi.waitFor(() => expect(log.info).toHaveBeenCalled());
    await stop();
    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatch(/^virage-auto-/);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('cancels a running backup when stopped', async () => {
    const stop = await startAutoBackup(source, 7, log);
    await stop();
    expect(fs.existsSync(ctx.backupsDir) ? stored() : []).toEqual([]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('can be turned off', async () => {
    const stop = await startAutoBackup(source, 0, log);
    await stop();
    expect(fs.existsSync(ctx.backupsDir)).toBe(false);
  });
});
