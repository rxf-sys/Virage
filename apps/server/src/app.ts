import fs from 'node:fs';
import path from 'node:path';
import compress from '@fastify/compress';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import type { BackupStatus } from '@virage/shared';
import Fastify from 'fastify';
import { registerAuth } from './auth.js';
import { type DatabaseHandle, isDatabaseHealthy } from './db/client.js';
import { notFound, registerErrorHandler } from './errors.js';
import { fileRoutes, MAX_UPLOAD_BYTES } from './routes/files.js';
import { faultRoutes } from './routes/faults.js';
import { codingRoutes } from './routes/codings.js';
import { fixedCostRoutes } from './routes/fixedCosts.js';
import { fuelRoutes } from './routes/fuel.js';
import { notificationRoutes } from './routes/notifications.js';
import { hotspotRoutes } from './routes/hotspots.js';
import { logRoutes } from './routes/logs.js';
import { maintenanceRoutes } from './routes/maintenance.js';
import { projectRoutes } from './routes/projects.js';
import { vehicleRoutes } from './routes/vehicles.js';
import { backupRoutes } from './routes/backup.js';
import { timelineRoutes } from './routes/timeline.js';
import { valueRoutes } from './routes/value.js';
import { versionRoutes } from './routes/versions.js';
import type { ReceiptReader } from './receipts.js';
import { receiptRoutes } from './routes/receipts.js';
import { dashboardRoutes } from './routes/dashboards.js';
import { announceChanges, integrationRoutes } from './routes/integrations.js';
import { stockRoutes } from './routes/stock.js';
import { wishlistRoutes } from './routes/wishlist.js';
import { type PushSender, sendWebPush } from './push.js';
import { registerSecurity } from './security.js';
import { createThumbnails } from './thumbnails.js';
import { postWebhook, type WebhookSender } from './webhooks.js';
import { type App, type ZodTypeProvider, zodValidator } from './validation.js';

export interface AppOptions {
  db: DatabaseHandle;
  /** Directory where uploaded photos and documents are stored. */
  uploadsDir: string;
  /** Directory for files that can be made again at any time. */
  cacheDir: string;
  /** Directory for backups; holds the temporary database copy during a download. */
  backupsDir: string;
  /** Directory of the built web app. Served when it contains index.html. */
  webDist?: string;
  /** Address the app is opened with. Set, it turns on the passkey login. */
  appOrigin?: string;
  /** Further host names the app may be opened with while the login is off. */
  allowedHosts?: string[];
  /** How the automatic backups are doing. Left out, the app shows them as turned off. */
  backupStatus?: () => BackupStatus;
  /** Replaces the push services in tests. */
  sendPush?: PushSender;
  /** Replaces the calls to other systems in tests. */
  sendWebhook?: WebhookSender;
  /** Reads photos of receipts. Left out, the app does not offer it. */
  readReceipt?: ReceiptReader;
  logger?: boolean;
}

const ONE_YEAR_S = 365 * 24 * 60 * 60;

const packageFile = new URL('../package.json', import.meta.url);
export const APP_VERSION = (JSON.parse(fs.readFileSync(packageFile, 'utf8')) as { version: string }).version;

export async function buildApp(options: AppOptions): Promise<App> {
  const { db, uploadsDir, cacheDir, backupsDir, webDist, appOrigin, allowedHosts = [], sendPush = sendWebPush, sendWebhook = postWebhook, readReceipt, logger = false } = options;
  const { backupStatus = () => ({ daily: null, copy: null }) } = options;
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(zodValidator);
  registerErrorHandler(app);
  const indexFile = webDist ? path.join(webDist, 'index.html') : undefined;
  const serveWeb = webDist !== undefined && indexFile !== undefined && fs.existsSync(indexFile);

  await registerSecurity(app, { appOrigin, allowedHosts, html: serveWeb ? fs.readFileSync(indexFile, 'utf8') : '' });
  await registerAuth(app, { orm: db.orm, appOrigin });

  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
  // Only the answers of the API: files of the web app are compressed when it is built, photos and backups already are.
  await app.register(compress, { customTypes: /^application\/json/, encodings: ['br', 'gzip'], globalDecompression: false });

  app.get('/api/health', { config: { public: true } }, async (_request, reply) => {
    let dbOk = false;
    try {
      dbOk = isDatabaseHealthy(db.sqlite);
    } catch (error) {
      app.log.error({ err: error }, 'database health check failed');
    }
    return reply.code(dbOk ? 200 : 503).send({
      status: dbOk ? 'ok' : 'degraded',
      version: APP_VERSION,
      database: dbOk ? 'ok' : 'unavailable',
    });
  });

  // Before the routes: hooks only apply to what is registered after them.
  announceChanges(app, db.orm, sendWebhook);

  const thumbnails = createThumbnails(cacheDir);
  await app.register(vehicleRoutes, { orm: db.orm, uploadsDir, thumbnails });
  await app.register(fileRoutes, { orm: db.orm, uploadsDir, thumbnails });
  await app.register(projectRoutes, { orm: db.orm });
  await app.register(versionRoutes, { orm: db.orm });
  await app.register(maintenanceRoutes, { orm: db.orm });
  await app.register(logRoutes, { orm: db.orm, uploadsDir });
  await app.register(hotspotRoutes, { orm: db.orm });
  await app.register(fuelRoutes, { orm: db.orm });
  await app.register(fixedCostRoutes, { orm: db.orm });
  await app.register(codingRoutes, { orm: db.orm });
  await app.register(faultRoutes, { orm: db.orm });
  await app.register(stockRoutes, { orm: db.orm });
  await app.register(wishlistRoutes, { orm: db.orm });
  await app.register(valueRoutes, { orm: db.orm });
  await app.register(timelineRoutes, { orm: db.orm });
  await app.register(notificationRoutes, { orm: db.orm, sendPush, appOrigin });
  await app.register(receiptRoutes, { readReceipt });
  await app.register(dashboardRoutes, { orm: db.orm });
  await app.register(integrationRoutes, { orm: db.orm, sendWebhook, version: APP_VERSION });
  await app.register(backupRoutes, { sqlite: db.sqlite, uploadsDir, backupsDir, status: backupStatus });

  if (serveWeb) {
    const assetsDir = path.join(webDist, 'assets', path.sep);
    await app.register(fastifyStatic, {
      root: webDist,
      wildcard: false,
      // Sends the .br and .gz files next to the originals, see apps/web/build/precompress.ts.
      preCompressed: true,
      globIgnore: ['**/*.{br,gz}'],
      // The names in assets/ contain a hash of the content. Everything else keeps its name and can change with an update.
      setHeaders: (reply, file) => {
        reply.header('cache-control', file.startsWith(assetsDir) ? `public, max-age=${ONE_YEAR_S}, immutable` : 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith('/api/') || request.url === '/api';
    // A missing build file must fail as such: after an update, open pages still ask for files of the old build.
    const isBuildFile = request.url.startsWith('/assets/');
    if (serveWeb && request.method === 'GET' && !isApi && !isBuildFile) {
      // Client-side routing: unknown paths get the app shell.
      return reply.type('text/html').sendFile('index.html');
    }
    throw notFound(request.url);
  });

  return app;
}
