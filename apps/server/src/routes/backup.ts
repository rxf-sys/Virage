import { Readable } from 'node:stream';
import { todayIso } from '@virage/shared';
import { type BackupSource, createBackup } from '../backup.js';
import type { App } from '../validation.js';

/** Full backup as ZIP download; cli/restore.ts reads it back. */
export async function backupRoutes(app: App, source: BackupSource) {
  app.get('/api/backup', async (_request, reply) => {
    const now = new Date();
    const filename = `virage-backup-${todayIso(now)}.zip`;
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(Readable.from(createBackup(source, now)));
  });
}
