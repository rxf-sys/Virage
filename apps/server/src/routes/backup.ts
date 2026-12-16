import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Sqlite } from '../db/client.js';
import { createZip, type ZipEntry } from '../zip.js';

/** Every file below `dir`, with its path relative to `dir`; empty when the folder does not exist yet. */
function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort();
}

/**
 * Full backup as ZIP: a consistent copy of the database plus all uploads.
 * The layout mirrors DATA_DIR, so unpacking it there restores the instance.
 */
export async function backupRoutes(app: FastifyInstance, { sqlite, uploadsDir }: { sqlite: Sqlite; uploadsDir: string }) {
  app.get('/api/backup', async (_request, reply) => {
    const now = new Date();
    const entries: ZipEntry[] = [{ name: 'virage.db', data: sqlite.serialize(), modified: now }];
    for (const relative of listFiles(uploadsDir)) {
      const file = path.join(uploadsDir, relative);
      entries.push({
        name: ['uploads', ...relative.split(path.sep)].join('/'),
        data: fs.readFileSync(file),
        modified: fs.statSync(file).mtime,
      });
    }
    const manifest = { app: 'virage', createdAt: now.toISOString(), uploads: entries.length - 1 };
    entries.push({ name: 'backup.json', data: Buffer.from(JSON.stringify(manifest, null, 2)), modified: now });

    const filename = `virage-backup-${now.toISOString().slice(0, 10)}.zip`;
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(createZip(entries));
  });
}
