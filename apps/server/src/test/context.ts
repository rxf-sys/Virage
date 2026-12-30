import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { type AppOptions, buildApp } from '../app.js';
import { DEFAULT_MIGRATIONS_DIR } from '../config.js';
import { type DatabaseHandle, openDatabase } from '../db/client.js';
import type { App } from '../validation.js';

export interface TestContext {
  app: App;
  db: DatabaseHandle;
  dir: string;
  uploadsDir: string;
  backupsDir: string;
  close: () => Promise<void>;
}

export async function createTestContext(options: Pick<AppOptions, 'webDist' | 'appOrigin' | 'allowedHosts' | 'sendPush' | 'sendWebhook' | 'readReceipt' | 'backupStatus'> = {}): Promise<TestContext> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'virage-test-'));
  const uploadsDir = path.join(dir, 'uploads');
  const backupsDir = path.join(dir, 'backups');
  const db = openDatabase(':memory:', DEFAULT_MIGRATIONS_DIR);
  const app = await buildApp({ db, uploadsDir, cacheDir: path.join(dir, 'cache'), backupsDir, ...options });
  return {
    app,
    db,
    dir,
    uploadsDir,
    backupsDir,
    close: async () => {
      await app.close();
      if (db.sqlite.open) db.sqlite.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Builds a multipart/form-data body with a single file field. */
export function multipartFile(filename: string, mimeType: string, content: Buffer) {
  const boundary = '----virage-test-boundary';
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([head, content, tail]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}
