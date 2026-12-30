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
  /** Second folder for the daily backups, meant to be on another disk or a network drive. */
  backupCopyDir: string | undefined;
  webDist: string;
  migrationsDir: string;
  /** Address the app is opened with. Set, it turns on the passkey login. */
  appOrigin: string | undefined;
  /** Further host names the app may be opened with while the login is off. */
  allowedHosts: string[];
  /** Access to the Claude API, for reading receipts. Without it, the app does not offer that. */
  claude: { apiKey: string; model: string } | undefined;
}

/** Migrations live in apps/server/drizzle, one level above both src/ and dist/. */
export const DEFAULT_MIGRATIONS_DIR = path.resolve(here, '../drizzle');

function parseAppOrigin(value: string): string {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const invalid = (reason: string) => new Error(`Invalid APP_ORIGIN "${value}": ${reason}`);
  if (!url || !['http:', 'https:'].includes(url.protocol)) throw invalid('expected something like https://virage.example.ts.net');
  if (url.pathname !== '/' || url.search || url.hash || url.username) throw invalid('only scheme, host and port are allowed');
  if (/^[\d.]+$|^\[/.test(url.hostname)) throw invalid('passkeys need a host name, not an IP address');
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw invalid('passkeys need https');
  return url.origin;
}

function parseClaude({ ANTHROPIC_API_KEY: apiKey, ANTHROPIC_MODEL: model }: NodeJS.ProcessEnv): Config['claude'] {
  if (!apiKey) return undefined;
  // The choice decides about the price, so there is no silent default.
  if (!model) throw new Error('ANTHROPIC_API_KEY needs ANTHROPIC_MODEL as well: the id of the model that reads the receipts');
  return { apiKey, model };
}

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
  const backupsDir = path.resolve(env.BACKUP_DIR || path.join(dataDir, 'backups'));
  const backupCopyDir = env.BACKUP_COPY_DIR ? path.resolve(env.BACKUP_COPY_DIR) : undefined;
  if (backupCopyDir === backupsDir) throw new Error(`Invalid BACKUP_COPY_DIR: ${backupCopyDir} already holds the backups`);
  return {
    port,
    host: env.HOST ?? '0.0.0.0',
    dataDir,
    backupsDir,
    backupKeep,
    backupCopyDir,
    // In the built layout the web bundle sits next to the server: apps/web/dist.
    webDist: path.resolve(env.WEB_DIST ?? path.join(here, '../../web/dist')),
    migrationsDir: DEFAULT_MIGRATIONS_DIR,
    appOrigin: env.APP_ORIGIN ? parseAppOrigin(env.APP_ORIGIN) : undefined,
    allowedHosts: (env.ALLOWED_HOSTS ?? '').split(',').map((host) => host.trim().toLowerCase()).filter(Boolean),
    claude: parseClaude(env),
  };
}
