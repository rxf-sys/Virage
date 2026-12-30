import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import type { Plugin } from 'vite';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

/** Formats that shrink a lot. Pictures are compressed by themselves. */
const COMPRESSIBLE = /\.(css|html|js|svg|wasm|webmanifest)$/;
/** Smaller files fit into the first packet of an answer anyway. */
const MIN_BYTES = 1024;

/** Writes a .br and a .gz copy next to every larger text file of a build. The server picks the one a browser accepts. */
export async function precompressDir(dir: string): Promise<void> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isFile() && COMPRESSIBLE.test(entry.name))
      .map(async (entry) => {
        const file = path.join(entry.parentPath, entry.name);
        const content = await fs.readFile(file);
        if (content.length < MIN_BYTES) return;
        // The highest quality of both, which takes too long for anything but a build. For brotli it is the default.
        const [br, gz] = await Promise.all([brotli(content), gzip(content, { level: 9 })]);
        await Promise.all([fs.writeFile(`${file}.br`, br), fs.writeFile(`${file}.gz`, gz)]);
      }),
  );
}

export function precompress(): Plugin {
  let outDir: string;
  return {
    name: 'virage:precompress',
    apply: 'build',
    configResolved: (config) => {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      // The service worker is written at the very end of a build and has to be there already.
      order: 'post',
      sequential: true,
      handler: async (error) => {
        if (!error) await precompressDir(outDir);
      },
    },
  };
}
