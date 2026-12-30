// @vitest-environment node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { precompressDir } from './precompress';

let dir: string;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'virage-precompress-'));
  await fs.mkdir(path.join(dir, 'assets'));
});
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

const listing = async () => (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => entry.name).sort();

it('writes copies that unpack to the original, in subfolders as well', async () => {
  const script = 'export const virage = "Übersicht";\n'.repeat(100);
  await fs.writeFile(path.join(dir, 'sw.js'), script);
  await fs.writeFile(path.join(dir, 'assets/index-abc.js'), script);

  await precompressDir(dir);

  for (const file of ['sw.js', 'assets/index-abc.js']) {
    const brotli = await fs.readFile(path.join(dir, `${file}.br`));
    const gzip = await fs.readFile(path.join(dir, `${file}.gz`));
    expect(brotliDecompressSync(brotli).toString()).toBe(script);
    expect(gunzipSync(gzip).toString()).toBe(script);
    expect(brotli.length).toBeLessThan(script.length / 5);
    expect(await fs.readFile(path.join(dir, file), 'utf8')).toBe(script);
  }
});

it('leaves small files and pictures alone', async () => {
  await fs.writeFile(path.join(dir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await fs.writeFile(path.join(dir, 'icon.png'), Buffer.alloc(5000));

  await precompressDir(dir);

  expect(await listing()).toEqual(['favicon.svg', 'icon.png']);
});
