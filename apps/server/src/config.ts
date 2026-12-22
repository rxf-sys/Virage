import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  /** Automatic backups and database copies made before migrations. */
  backupsDir: string;
  /** Number of daily backups to keep; 0 turns them off. */
  backupKeep: number;
  webDist: string;
  migrationsDir: string;
}

/** Migrations live in apps/server/drizzle, one level above both src/ and dist/. */
export const DEFAULT_MIGRATIONS_DIR = path.resolve(here, '../drizzle');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  const backupKeep = Number(env.BACKUP_KEEP || 7);
  if (!Number.isInteger(backupKeep) || backupKeep < 0) {
    throw new Error(`Invalid BACKUP_KEEP: ${env.BACKUP_KEEP}`);
  }
  const dataDir = path.resolve(env.DATA_DIR ?? './data');
  return {
    port,
    host: env.HOST ?? '0.0.0.0',
    dataDir,
    backupsDir: path.resolve(env.BACKUP_DIR || path.join(dataDir, 'backups')),
    backupKeep,
    // In the built layout the web bundle sits next to the server: apps/web/dist.
    webDist: path.resolve(env.WEB_DIST ?? path.join(here, '../../web/dist')),
    migrationsDir: DEFAULT_MIGRATIONS_DIR,
  };
}
