import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AutoBackup, type AutoBackupOptions, createAutoBackup } from './autoBackup.js';
import { type BackupSource, runAutoBackup } from './backup.js';
import { createTestContext, type TestContext } from './test/context.js';

const HOUR = 60 * 60 * 1000;
const START = '2026-12-28T03:20:30';

let ctx: TestContext;
let source: BackupSource;
let copyDir: string;
let current: AutoBackup | undefined;
const log = { info: vi.fn(), error: vi.fn() };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(START) });
  vi.clearAllMocks();
  ctx = await createTestContext();
  source = { sqlite: ctx.db.sqlite, uploadsDir: ctx.uploadsDir, backupsDir: ctx.backupsDir };
  copyDir = path.join(ctx.dir, 'nas');
});

afterEach(async () => {
  await current?.stop();
  current = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
  await ctx.close();
});

/** Within the minute: `vi.waitFor` moves the clock a little with every try. */
const around = (time: string) => expect.stringContaining(new Date(time).toISOString().slice(0, 16)) as string;
const stored = (dir = ctx.backupsDir) => fs.readdirSync(dir).sort();
const failure = (code: string) => Object.assign(new Error(code), { code });

async function start(options: Partial<AutoBackupOptions> = {}): Promise<AutoBackup> {
  current = createAutoBackup({ orm: ctx.db.orm, source, keep: 2, copyDir: undefined, ...options });
  await current.start(log);
  return current;
}

async function restart(options: Partial<AutoBackupOptions> = {}): Promise<AutoBackup> {
  await current?.stop();
  return start(options);
}

/** Moves on to the given time and lets the check of that hour run. */
function moveTo(time: string) {
  vi.setSystemTime(new Date(new Date(time).getTime() - HOUR));
  vi.advanceTimersByTime(HOUR);
}

describe('daily backup', () => {
  it('cleans up after a crash, backs up right away and tells about it', async () => {
    fs.mkdirSync(ctx.backupsDir);
    fs.writeFileSync(path.join(ctx.backupsDir, '.tmp-left-over.zip'), 'partial');
    const { status } = await start();
    await vi.waitFor(() => expect(status().daily?.count).toBe(1));
    expect(status()).toEqual({ daily: { newestAt: around(START), count: 1, failure: null }, copy: null });
    expect(stored()).toEqual(['virage-auto-2026-12-28-032030.zip']);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('knows older backups at once', async () => {
    await runAutoBackup(source, 2, new Date('2026-12-28T03:00:00'));
    const { status } = await start();
    expect(status().daily).toEqual({ newestAt: new Date('2026-12-28T03:00:00').toISOString(), count: 1, failure: null });
  });

  it('remembers a failure, also over a restart, until a backup works again', async () => {
    await runAutoBackup(source, 2, new Date('2026-12-27T03:00:00'));
    const statfs = vi.spyOn(fs.promises, 'statfs').mockRejectedValue(failure('EROFS'));
    const expected = { newestAt: new Date('2026-12-27T03:00:00').toISOString(), count: 1, failure: { since: around(START), problem: 'notWritable' } };
    const first = await start();
    await vi.waitFor(() => expect(first.status().daily).toEqual(expected));

    moveTo('2026-12-28T04:20:30');
    await vi.waitFor(() => expect(log.error).toHaveBeenCalledTimes(2));
    expect(first.status().daily).toEqual(expected);

    statfs.mockImplementation(() => new Promise(() => {}));
    const second = await restart();
    expect(second.status().daily).toEqual(expected);

    statfs.mockRestore();
    const third = await restart();
    await vi.waitFor(() => expect(third.status().daily).toMatchObject({ count: 2, failure: null }));
    expect((await restart()).status().daily?.failure).toBeNull();
  });

  it('lets the server start with a folder that cannot be read', async () => {
    vi.spyOn(fs.promises, 'readdir').mockRejectedValue(failure('EACCES'));
    const { status } = await start();
    await vi.waitFor(() => expect(status().daily?.failure?.problem).toBe('notWritable'));
  });

  it('says why it failed', async () => {
    const statfs = vi.spyOn(fs.promises, 'statfs');
    for (const [error, problem] of [
      [failure('ENOSPC'), 'diskFull'],
      [failure('EACCES'), 'notWritable'],
      [failure('EIO'), 'unreachable'],
      [new Error('who knows'), 'other'],
    ] as const) {
      statfs.mockRejectedValue(error);
      const { status } = await restart();
      await vi.waitFor(() => expect(status().daily?.failure?.problem).toBe(problem));
    }
    statfs.mockResolvedValue({ bavail: 1000, bsize: 4096 } as Awaited<ReturnType<typeof fs.promises.statfs>>);
    const { status } = await restart();
    await vi.waitFor(() => expect(status().daily?.failure?.problem).toBe('diskFull'));
  });

  it('tells after every check how it went', async () => {
    const onChecked = vi.fn();
    vi.spyOn(fs.promises, 'statfs').mockRejectedValue(failure('EACCES'));
    await start({ onChecked });
    await vi.waitFor(() => expect(onChecked).toHaveBeenCalledOnce());
    expect(onChecked).toHaveBeenCalledWith(expect.objectContaining({ daily: expect.objectContaining({ failure: { since: around(START), problem: 'notWritable' } }) }));
    moveTo('2026-12-28T04:20:30');
    await vi.waitFor(() => expect(onChecked).toHaveBeenCalledTimes(2));
  });

  it('tells about a failure that cannot be saved, because the disk is full for the database as well', async () => {
    const onChecked = vi.fn();
    vi.spyOn(fs.promises, 'statfs').mockRejectedValue(failure('ENOSPC'));
    ctx.db.sqlite.pragma('query_only = ON');
    await start({ onChecked });
    await vi.waitFor(() => expect(onChecked).toHaveBeenCalledOnce());
    expect(onChecked).toHaveBeenCalledWith(expect.objectContaining({ daily: expect.objectContaining({ failure: { since: around(START), problem: 'diskFull' } }) }));
    expect(log.error).toHaveBeenCalledTimes(2);
  });

  it('lets a notice go out before it stops', async () => {
    let sent = () => {};
    const onChecked = vi.fn(() => new Promise<void>((resolve) => (sent = resolve)));
    const { stop } = await start({ onChecked });
    await vi.waitFor(() => expect(onChecked).toHaveBeenCalledOnce());
    const stopped = vi.fn();
    const stopping = stop().then(stopped);
    await new Promise(setImmediate);
    expect(stopped).not.toHaveBeenCalled();
    sent();
    await stopping;
  });

  it('cancels a running backup when stopped', async () => {
    const { stop } = await start();
    await stop();
    expect(fs.existsSync(ctx.backupsDir) ? stored() : []).toEqual([]);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('can be turned off', async () => {
    const { status, stop } = await start({ keep: 0, copyDir });
    await stop();
    expect(status()).toEqual({ daily: null, copy: null });
    expect(fs.existsSync(ctx.backupsDir)).toBe(false);
  });
});

describe('second folder', () => {
  it('gets every backup and keeps as many', async () => {
    fs.mkdirSync(copyDir);
    fs.writeFileSync(path.join(copyDir, 'holiday.jpg'), 'not ours');
    const { status } = await start({ copyDir });
    for (const [day, count] of [[28, 1], [29, 2], [30, 2]] as const) {
      if (day > 28) moveTo(`2026-12-${day}T03:20:30`);
      await vi.waitFor(() => expect(status().copy).toEqual({ newestAt: around(`2026-12-${day}T03:20:30`), count, failure: null, sameDisk: true }));
    }
    expect(stored()).toHaveLength(2);
    expect(stored(copyDir)).toEqual(['holiday.jpg', ...stored()]);
    expect(fs.readFileSync(path.join(copyDir, stored(copyDir)[2]!))).toEqual(fs.readFileSync(path.join(ctx.backupsDir, stored()[1]!)));
  });

  it('catches up as soon as it can be reached, and is never made up', async () => {
    const { status } = await start({ copyDir });
    await vi.waitFor(() => expect(status().copy?.failure).toEqual({ since: around(START), problem: 'unreachable' }));
    expect(status().daily).toMatchObject({ count: 1, failure: null });
    expect(fs.existsSync(copyDir)).toBe(false);

    fs.mkdirSync(copyDir);
    moveTo('2026-12-28T04:20:30');
    await vi.waitFor(() => expect(status().copy).toMatchObject({ newestAt: around(START), count: 1, failure: null }));
  });

  it('does not hold up the daily backup when it hangs', async () => {
    const { readdir } = fs.promises;
    vi.spyOn(fs.promises, 'readdir').mockImplementation(((dir: string, options: object) => (dir === copyDir ? new Promise(() => {}) : readdir(dir, options as never))) as unknown as typeof readdir);
    const { status } = await start({ copyDir });
    await vi.waitFor(() => expect(status().daily?.count).toBe(1));
    expect(status().copy?.failure).toBeNull();
    moveTo('2026-12-29T03:20:30');
    await vi.waitFor(() => expect(status().daily?.count).toBe(2));
    await vi.waitFor(() => expect(status().copy?.failure).toEqual({ since: around('2026-12-29T03:20:30'), problem: 'stuck' }));
  });

  it('knows whether it lies on another disk', async () => {
    fs.mkdirSync(copyDir);
    const { stat } = fs.promises;
    vi.spyOn(fs.promises, 'stat').mockImplementation((async (file: string) => {
      const stats = await stat(file);
      if (file === copyDir) stats.dev += 1;
      return stats;
    }) as unknown as typeof stat);
    const { status } = await start({ copyDir });
    await vi.waitFor(() => expect(status().copy).toMatchObject({ count: 1, sameDisk: false }));
  });
});
