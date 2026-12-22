import { createHash, randomBytes, randomInt } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { type SessionRow, sessions } from './db/schema.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_MS = 30 * DAY_MS;
export const SESSION_SECONDS = SESSION_MS / 1000;
export const CODE_MINUTES = 15;

/** Without 0/O and 1/I, which are easy to mix up when typing. */
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 10;

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');
const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString();
const now = () => new Date().toISOString();

const valid = (secret: string, kind: SessionRow['kind']) =>
  and(eq(sessions.secretHash, hash(secret)), eq(sessions.kind, kind), gt(sessions.expiresAt, now()));

/** Opens a session and returns the secret for the cookie. */
export function createSession(orm: Orm, passkeyId: string | null): string {
  orm.delete(sessions).where(lte(sessions.expiresAt, now())).run();
  const secret = randomBytes(32).toString('base64url');
  orm.insert(sessions).values({ secretHash: hash(secret), kind: 'session', passkeyId, expiresAt: inFuture(SESSION_MS) }).run();
  return secret;
}

export function findSession(orm: Orm, secret: string): SessionRow | undefined {
  return orm.select().from(sessions).where(valid(secret, 'session')).get();
}

/** Pushes back the end of a session in use, at most once a day. Returns whether it did. */
export function extendSession(orm: Orm, session: SessionRow): boolean {
  if (Date.parse(session.expiresAt) - Date.now() > SESSION_MS - DAY_MS) return false;
  orm.update(sessions).set({ expiresAt: inFuture(SESSION_MS) }).where(eq(sessions.secretHash, session.secretHash)).run();
  return true;
}

export function endSession(orm: Orm, session: SessionRow): void {
  orm.delete(sessions).where(eq(sessions.secretHash, session.secretHash)).run();
}

/** Creates a one-time login code; it replaces any earlier one. */
export function createLoginCode(orm: Orm): string {
  const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  orm.transaction((tx) => {
    tx.delete(sessions).where(eq(sessions.kind, 'code')).run();
    tx.insert(sessions).values({ secretHash: hash(code), kind: 'code', expiresAt: inFuture(CODE_MINUTES * 60 * 1000) }).run();
  });
  return `${code.slice(0, CODE_LENGTH / 2)}-${code.slice(CODE_LENGTH / 2)}`;
}

/** Uses up a login code. Case, spaces and dashes do not matter. */
export function redeemLoginCode(orm: Orm, input: string): boolean {
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return orm.delete(sessions).where(valid(code, 'code')).returning().all().length > 0;
}
