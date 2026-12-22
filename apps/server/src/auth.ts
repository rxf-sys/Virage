import rateLimit from '@fastify/rate-limit';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { asc, count, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Orm } from './db/client.js';
import { type PasskeyRow, passkeys, type SessionRow, sessions } from './db/schema.js';
import { createSession, endSession, extendSession, findSession, redeemLoginCode, SESSION_SECONDS } from './sessions.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Reachable without login. */
    public?: boolean;
  }
  interface FastifyRequest {
    session: SessionRow | null;
  }
}

const COOKIE = 'virage_session';
const CHALLENGE_MS = 5 * 60 * 1000;
const MAX_CHALLENGES = 1000;
/** One owner: the same handle on every device keeps passkey managers from listing several accounts. */
const OWNER = { userName: 'Virage', userID: new TextEncoder().encode('virage-owner') };
const LOGIN_ROUTE = { public: true, rateLimit: { max: 10, timeWindow: '1 minute' } };

export const hasPasskeys = (orm: Orm) => (orm.select({ n: count() }).from(passkeys).get()?.n ?? 0) > 0;

function readCookie(request: FastifyRequest): string | undefined {
  const pairs = (request.headers.cookie ?? '').split(';').map((pair) => pair.trim());
  return pairs.find((pair) => pair.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}

/** Challenges handed out and not used yet. They only live for minutes, so memory is enough. */
function createChallenges() {
  const open = new Map<string, number>();
  return {
    add(challenge: string) {
      for (const [key, expires] of open) if (expires < Date.now() || open.size >= MAX_CHALLENGES) open.delete(key);
      open.set(challenge, Date.now() + CHALLENGE_MS);
    },
    /** True once per challenge. */
    use(challenge: string) {
      const expires = open.get(challenge);
      open.delete(challenge);
      return expires !== undefined && expires >= Date.now();
    },
  };
}

const toPasskeyDto = (row: PasskeyRow, session: SessionRow | null) => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
  current: row.id === session?.passkeyId,
});

const responseSchema = {
  type: 'object',
  required: ['id', 'rawId', 'response', 'type'],
  properties: { id: { type: 'string' }, rawId: { type: 'string' }, type: { type: 'string' }, response: { type: 'object' } },
};

/**
 * Passkey login for the single owner. Every API route needs a session unless it is marked public.
 * The first passkey, and a way back in after losing all of them, is a one-time code created on the server.
 */
export async function registerAuth(app: FastifyInstance, { orm, appOrigin }: { orm: Orm; appOrigin: string | undefined }): Promise<void> {
  app.decorateRequest('session', null);

  if (!appOrigin) {
    app.get('/api/auth', async () => ({ required: false }));
    return;
  }

  const rpID = new URL(appOrigin).hostname;
  const cookieFlags = `Path=/; HttpOnly; SameSite=Strict${appOrigin.startsWith('https:') ? '; Secure' : ''}`;
  const setCookie = (reply: FastifyReply, value: string, maxAge: number) =>
    reply.header('set-cookie', `${COOKIE}=${value}; Max-Age=${maxAge}; ${cookieFlags}`);
  const loginChallenges = createChallenges();
  const registrationChallenges = createChallenges();

  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => ({
      statusCode: context.statusCode,
      error: 'Too Many Requests',
      message: `too many attempts, try again in ${context.after}`,
    }),
  });

  app.addHook('onRequest', async (request, reply) => {
    const route = request.routeOptions;
    // Everything outside the API is the web app itself, which contains no data.
    if (!route.url?.startsWith('/api')) return;
    const secret = readCookie(request);
    const session = secret ? findSession(orm, secret) : undefined;
    if (secret && session) {
      request.session = session;
      if (extendSession(orm, session)) setCookie(reply, secret, SESSION_SECONDS);
    } else if (!route.config.public) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'login required' });
    }
  });

  app.get('/api/auth', { config: { public: true } }, async (request) => ({
    required: true,
    authenticated: request.session !== null,
    hasPasskeys: hasPasskeys(orm),
  }));

  app.post('/api/auth/login/options', { config: LOGIN_ROUTE }, async () => {
    // No list of passkeys: the device offers the ones it has for this host.
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
    loginChallenges.add(options.challenge);
    return options;
  });

  app.post<{ Body: AuthenticationResponseJSON }>('/api/auth/login', { config: LOGIN_ROUTE, schema: { body: responseSchema } }, async (request, reply) => {
    const passkey = orm.select().from(passkeys).where(eq(passkeys.id, request.body.id)).get();
    const denied = () => reply.code(401).send({ error: 'Unauthorized', message: 'passkey not accepted' });
    if (!passkey) return denied();
    let newCounter: number;
    try {
      const { verified, authenticationInfo } = await verifyAuthenticationResponse({
        response: request.body,
        expectedChallenge: (challenge) => loginChallenges.use(challenge),
        expectedOrigin: appOrigin,
        expectedRPID: rpID,
        credential: { id: passkey.id, publicKey: new Uint8Array(passkey.publicKey), counter: passkey.counter },
      });
      if (!verified) return denied();
      newCounter = authenticationInfo.newCounter;
    } catch (error) {
      request.log.warn({ err: error }, 'passkey login rejected');
      return denied();
    }
    orm.update(passkeys).set({ counter: newCounter, lastUsedAt: new Date().toISOString() }).where(eq(passkeys.id, passkey.id)).run();
    setCookie(reply, createSession(orm, passkey.id), SESSION_SECONDS);
    return reply.code(204).send();
  });

  app.post<{ Body: { code: string } }>(
    '/api/auth/code',
    {
      config: LOGIN_ROUTE,
      schema: { body: { type: 'object', required: ['code'], properties: { code: { type: 'string', maxLength: 50 } } } },
    },
    async (request, reply) => {
      if (!redeemLoginCode(orm, request.body.code)) {
        return reply.code(401).send({ error: 'Unauthorized', message: 'code not accepted' });
      }
      request.log.info('logged in with a login code');
      setCookie(reply, createSession(orm, null), SESSION_SECONDS);
      return reply.code(204).send();
    },
  );

  app.post('/api/auth/logout', async (request, reply) => {
    if (request.session) endSession(orm, request.session);
    setCookie(reply, '', 0);
    return reply.code(204).send();
  });

  app.get('/api/auth/passkeys', async (request) =>
    orm.select().from(passkeys).orderBy(asc(passkeys.createdAt)).all().map((row) => toPasskeyDto(row, request.session)),
  );

  app.post('/api/auth/passkeys/options', async () => {
    const existing = orm.select().from(passkeys).all();
    const options = await generateRegistrationOptions({
      rpName: 'Virage',
      rpID,
      ...OWNER,
      excludeCredentials: existing.map(({ id, transports }) => ({ id, transports })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    registrationChallenges.add(options.challenge);
    return options;
  });

  app.post<{ Body: { name: string; response: RegistrationResponseJSON } }>(
    '/api/auth/passkeys',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'response'],
          properties: { name: { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S' }, response: responseSchema },
        },
      },
    },
    async (request, reply) => {
      const { name, response } = request.body;
      const rejected = () => reply.code(400).send({ error: 'Bad Request', message: 'passkey not accepted' });
      let credential;
      try {
        const { verified, registrationInfo } = await verifyRegistrationResponse({
          response,
          expectedChallenge: (challenge) => registrationChallenges.use(challenge),
          expectedOrigin: appOrigin,
          expectedRPID: rpID,
        });
        if (!verified) return rejected();
        credential = registrationInfo.credential;
      } catch (error) {
        request.log.warn({ err: error }, 'passkey registration rejected');
        return rejected();
      }
      if (orm.select().from(passkeys).where(eq(passkeys.id, credential.id)).get()) {
        return reply.code(409).send({ error: 'Conflict', message: 'this passkey is already registered' });
      }
      const session = request.session;
      const row = orm.transaction((tx) => {
        const created = tx
          .insert(passkeys)
          .values({
            id: credential.id,
            publicKey: Buffer.from(credential.publicKey),
            counter: credential.counter,
            transports: credential.transports ?? [],
            name: name.trim(),
          })
          .returning()
          .get();
        // A session opened with a code belongs to the passkey made in it from now on.
        if (session && session.passkeyId === null) {
          tx.update(sessions).set({ passkeyId: created.id }).where(eq(sessions.secretHash, session.secretHash)).run();
          session.passkeyId = created.id;
        }
        return created;
      });
      return reply.code(201).send(toPasskeyDto(row, session));
    },
  );

  app.delete<{ Params: { id: string } }>('/api/auth/passkeys/:id', async (request, reply) => {
    const row = orm.select().from(passkeys).where(eq(passkeys.id, request.params.id)).get();
    if (!row) return reply.code(404).send({ error: 'Not Found', message: 'passkey not found' });
    if ((orm.select({ n: count() }).from(passkeys).get()?.n ?? 0) === 1) {
      return reply.code(409).send({ error: 'Conflict', message: 'the last passkey cannot be removed' });
    }
    orm.delete(passkeys).where(eq(passkeys.id, row.id)).run();
    return reply.code(204).send();
  });
}
