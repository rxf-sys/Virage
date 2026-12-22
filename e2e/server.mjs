// Starts the built server with a fresh data directory that is removed afterwards.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const fixedDir = process.env.E2E_DATA_DIR;
if (fixedDir) fs.rmSync(fixedDir, { recursive: true, force: true });
const dataDir = fixedDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'virage-e2e-'));
process.env.DATA_DIR = dataDir;
process.on('exit', () => fs.rmSync(dataDir, { recursive: true, force: true }));

await import('../apps/server/dist/index.js');
