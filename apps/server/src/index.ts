import path from 'node:path';
import { buildApp } from './app.js';
import { hasPasskeys } from './auth.js';
import { createAutoBackup } from './autoBackup.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/client.js';
import { sendBackupNotice, startDueNotices } from './notices.js';
import { sendWebPush } from './push.js';
import { createReceiptReader } from './receipts.js';
import { postWebhook } from './webhooks.js';

const config = loadConfig();
const uploadsDir = path.join(config.dataDir, 'uploads');
const db = openDatabase(path.join(config.dataDir, 'virage.db'), config.migrationsDir, config.backupsDir);
const autoBackup = createAutoBackup({
  orm: db.orm,
  source: { sqlite: db.sqlite, uploadsDir, backupsDir: config.backupsDir },
  keep: config.backupKeep,
  copyDir: config.backupCopyDir,
  onChecked: (status) => sendBackupNotice(db.orm, sendWebPush, status, new Date(), app.log),
});
const app = await buildApp({
  db,
  uploadsDir,
  cacheDir: path.join(config.dataDir, 'cache'),
  backupsDir: config.backupsDir,
  webDist: config.webDist,
  appOrigin: config.appOrigin,
  allowedHosts: config.allowedHosts,
  readReceipt: config.claude && createReceiptReader(config.claude),
  backupStatus: autoBackup.status,
  logger: true,
});

await autoBackup.start(app.log);
const stopDueNotices = startDueNotices(db.orm, { sendPush: sendWebPush, sendWebhook: postWebhook }, app.log);

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down');
  await Promise.all([autoBackup.stop(), stopDueNotices()]);
  await app.close();
  db.sqlite.close();
  process.exit(0);
}

process.once('SIGINT', (signal) => void shutdown(signal));
process.once('SIGTERM', (signal) => void shutdown(signal));

await app.listen({ port: config.port, host: config.host });
if (config.appOrigin && !hasPasskeys(db.orm)) {
  app.log.warn('no passkey registered yet: create a login code on the server with "node apps/server/dist/cli/login-code.js"');
}
