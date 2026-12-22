import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readZip } from './test/zip.js';
import { createZip, type ZipEntry, ZipFile } from './zip.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-zip-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const modified = new Date('2026-12-16T10:00:00');
const entry = (name: string, ...content: Buffer[]): ZipEntry => ({ name, modified, size: Buffer.concat(content).length, content });

/** Collects the archive and also stores it, so both readers can check it. */
async function zipOf(...entries: ZipEntry[]) {
  const archive = await buffer(createZip(entries));
  const file = path.join(dir, 'test.zip');
  fs.writeFileSync(file, archive);
  return { archive, file };
}

describe('createZip', () => {
  const text = Buffer.from('Golf VII GTI '.repeat(200));
  const random = Buffer.from(Array.from({ length: 64 }, (_, i) => (i * 97) % 251));

  it('writes entries that read back unchanged', async () => {
    const { archive } = await zipOf(
      entry('virage.db', text.subarray(0, 100), text.subarray(100)),
      entry('uploads/fotos/Bild ä.jpg', random),
      { ...entry('empty.txt'), modified: new Date('1970-01-01T00:00:00') },
    );
    expect(archive.length).toBeLessThan(text.length);
    const files = readZip(archive);
    expect([...files.keys()]).toEqual(['virage.db', 'uploads/fotos/Bild ä.jpg', 'empty.txt']);
    expect(files.get('virage.db')?.equals(text)).toBe(true);
    expect(files.get('uploads/fotos/Bild ä.jpg')?.equals(random)).toBe(true);
    expect(files.get('empty.txt')?.length).toBe(0);
  });

  it('writes an empty archive', async () => {
    expect(readZip((await zipOf()).archive).size).toBe(0);
  });

  it('passes on errors of a source', async () => {
    async function* broken() {
      yield text;
      throw new Error('disk failure');
    }
    await expect(buffer(createZip([{ name: 'a', modified, size: 1, content: broken() }]))).rejects.toThrow('disk failure');
  });
});

describe('ZipFile', () => {
  it('reads entries back', async () => {
    const { file } = await zipOf(entry('a.txt', Buffer.from('first')), entry('b.txt', Buffer.from('second')));
    const zip = await ZipFile.open(file);
    expect(zip.entries.map((e) => [e.name, e.size])).toEqual([['a.txt', 5], ['b.txt', 6]]);
    expect((await buffer(await zip.read(zip.entries[1]!))).toString()).toBe('second');
    await zip.close();
  });

  // Compresses 65,536 entries, which takes a few seconds.
  it('uses ZIP64 for more entries than the classic format allows', { timeout: 60_000 }, async () => {
    const { file } = await zipOf(...Array.from({ length: 65_536 }, (_, i) => entry(`f${i}`)));
    const zip = await ZipFile.open(file);
    expect(zip.entries).toHaveLength(65_536);
    expect(zip.entries.at(-1)?.name).toBe('f65535');
    await zip.close();
  });

  it('uses ZIP64 for entries announced as larger than 4 GB', async () => {
    const { file } = await zipOf({ ...entry('huge.bin', Buffer.from('small after all')), size: 5e9 }, entry('next.txt', Buffer.from('next')));
    const zip = await ZipFile.open(file);
    expect((await buffer(await zip.read(zip.entries[0]!))).toString()).toBe('small after all');
    expect((await buffer(await zip.read(zip.entries[1]!))).toString()).toBe('next');
    await zip.close();
  });

  it('notices damaged content', async () => {
    const { archive, file } = await zipOf(entry('a.txt', Buffer.from('some content')));
    const at = 30 + 'a.txt'.length + 3;
    archive[at] = archive[at]! ^ 0xff;
    fs.writeFileSync(file, archive);
    const zip = await ZipFile.open(file);
    await expect(buffer(await zip.read(zip.entries[0]!))).rejects.toThrow();
    await zip.close();
  });

  it('rejects files that are no complete archive', async () => {
    const { archive, file } = await zipOf(entry('a.txt', Buffer.from('some content')));
    for (const content of [Buffer.alloc(0), Buffer.from('no zip'), archive.subarray(0, archive.length - 10)]) {
      fs.writeFileSync(file, content);
      await expect(ZipFile.open(file)).rejects.toThrow('not a ZIP archive or incomplete');
    }
  });
});
