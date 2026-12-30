import { Readable } from 'node:stream';
import { type BackupStatus, todayIso } from '@virage/shared';
import { type BackupSource, createBackup } from '../backup.js';
import type { App } from '../validation.js';

/** Full backup as ZIP download, which cli/restore.ts reads back, and how the automatic ones are doing. */
export async function backupRoutes(app: App, { status, ...source }: BackupSource & { status: () => BackupStatus }) {
  app.get('/api/backup', async (_request, reply) => {
    const now = new Date();
    const filename = `virage-backup-${todayIso(now)}.zip`;
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(Readable.from(createBackup(source, now)));
  });

  app.get('/api/backup/status', async () => status());
}
