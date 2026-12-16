import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  dataDir: string;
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
  return {
    port,
    host: env.HOST ?? '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    // In the built layout the web bundle sits next to the server: apps/web/dist.
    webDist: path.resolve(env.WEB_DIST ?? path.join(here, '../../web/dist')),
    migrationsDir: DEFAULT_MIGRATIONS_DIR,
  };
}
