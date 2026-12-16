import path from 'node:path';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/client.js';

const config = loadConfig();
const db = openDatabase(path.join(config.dataDir, 'virage.db'), config.migrationsDir);
const app = await buildApp({
  db,
  uploadsDir: path.join(config.dataDir, 'uploads'),
  webDist: config.webDist,
  logger: true,
});

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  db.sqlite.close();
  process.exit(0);
}

process.once('SIGINT', (signal) => void shutdown(signal));
process.once('SIGTERM', (signal) => void shutdown(signal));

await app.listen({ port: config.port, host: config.host });
