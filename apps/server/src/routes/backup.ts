import { Readable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { type BackupSource, createBackup } from '../backup.js';

/** Full backup as ZIP download; cli/restore.ts reads it back. */
export async function backupRoutes(app: FastifyInstance, source: BackupSource) {
  app.get('/api/backup', async (_request, reply) => {
    const now = new Date();
    const filename = `virage-backup-${now.toISOString().slice(0, 10)}.zip`;
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(Readable.from(createBackup(source, now)));
  });
}
