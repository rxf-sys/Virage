import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { type Db, isDatabaseHealthy } from './db/client.js';

export interface AppOptions {
  db: Db;
  /** Directory of the built web app. Served when it contains index.html. */
  webDist?: string;
  logger?: boolean;
}

export const APP_VERSION = '0.1.0';

export async function buildApp({ db, webDist, logger = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger });

  app.get('/api/health', async (_request, reply) => {
    let dbOk = false;
    try {
      dbOk = isDatabaseHealthy(db);
    } catch (error) {
      app.log.error({ err: error }, 'database health check failed');
    }
    return reply.code(dbOk ? 200 : 503).send({
      status: dbOk ? 'ok' : 'degraded',
      version: APP_VERSION,
      database: dbOk ? 'ok' : 'unavailable',
    });
  });

  const indexFile = webDist ? path.join(webDist, 'index.html') : undefined;
  const serveWeb = webDist !== undefined && indexFile !== undefined && fs.existsSync(indexFile);
  if (serveWeb) {
    await app.register(fastifyStatic, { root: webDist, wildcard: false });
  }

  app.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith('/api/') || request.url === '/api';
    if (serveWeb && request.method === 'GET' && !isApi) {
      // Client-side routing: unknown paths get the app shell.
      return reply.type('text/html').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Not Found', path: request.url });
  });

  return app;
}
