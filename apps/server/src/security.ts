import { createHash } from 'node:crypto';
import helmet from '@fastify/helmet';
import type { FastifyInstance, FastifyRequest } from 'fastify';

export interface SecurityOptions {
  appOrigin: string | undefined;
  allowedHosts: string[];
  /** The page the server delivers; its inline scripts are allowed by hash. */
  html: string;
}

/** Names that only resolve inside a private network. */
const PRIVATE_SUFFIXES = ['.local', '.lan', '.internal', '.home.arpa', '.fritz.box', '.ts.net', '.localhost'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hostnameOf(host: string): string | undefined {
  const url = `http://${host}`;
  return URL.canParse(url) ? new URL(url).hostname : undefined;
}

/**
 * Without a fixed address, only names a foreign website cannot point at this server are fine
 * (DNS rebinding): IP addresses, plain machine names and private domains.
 */
export function isPrivateHost(hostname: string): boolean {
  const isIp = /^[\d.]+$/.test(hostname) || hostname.startsWith('[');
  return isIp || !hostname.includes('.') || PRIVATE_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

/** Whether a request that changes data comes from the app itself (or from a non-browser client). */
export function isSameOrigin(headers: FastifyRequest['headers']): boolean {
  // Sent by browsers on https and localhost; cannot be set by a page.
  const site = headers['sec-fetch-site'];
  if (site !== undefined) return site === 'same-origin' || site === 'none';
  const { origin, host } = headers;
  if (origin === undefined) return true;
  return URL.canParse(origin) && new URL(origin).host === host;
}

const inlineScriptHashes = (html: string) =>
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code ?? '').digest('base64')}'`);

/** Security headers plus checks that requests address this server by its own name and come from its own pages. */
export async function registerSecurity(app: FastifyInstance, { appOrigin, allowedHosts, html }: SecurityOptions): Promise<void> {
  const https = appOrigin?.startsWith('https:') ?? false;
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        // The Draco decoder for 3D models is WebAssembly in a worker made from a blob.
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", ...inlineScriptHashes(html)],
        workerSrc: ["'self'", 'blob:'],
        // Textures inside a .glb file are loaded through blob URLs.
        connectSrc: ["'self'", 'blob:', 'data:'],
        imgSrc: ["'self'", 'blob:', 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // Browsers ignore these over plain http and complain about it in the console.
    strictTransportSecurity: https ? { maxAge: 180 * 24 * 60 * 60, includeSubDomains: false } : false,
    crossOriginOpenerPolicy: https,
    originAgentCluster: https,
    referrerPolicy: { policy: 'same-origin' },
  });

  const appHost = appOrigin ? new URL(appOrigin).host : undefined;
  const isAllowedHost = (host: string) => {
    if (appHost) return host.toLowerCase() === appHost;
    const hostname = hostnameOf(host);
    return hostname !== undefined && (isPrivateHost(hostname) || allowedHosts.includes(hostname));
  };

  app.addHook('onRequest', async (request, reply) => {
    // Health checks address the container directly.
    if (request.routeOptions.url === '/api/health') return;
    if (!isAllowedHost(request.headers.host ?? '')) {
      const isPage = SAFE_METHODS.has(request.method) && !request.url.startsWith('/api');
      if (appOrigin && isPage) return reply.redirect(appOrigin + request.url);
      const message = appOrigin ? `open the app at ${appOrigin}` : 'unknown host name: add it to ALLOWED_HOSTS or set APP_ORIGIN';
      return reply.code(421).send({ error: 'Misdirected Request', message });
    }
    if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request.headers)) {
      return reply.code(403).send({ error: 'Forbidden', message: 'request from another website' });
    }
  });
}
