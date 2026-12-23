import { createHash, randomBytes } from 'node:crypto';
import type { AccessKey, CreatedAccessKey } from '@virage/shared';
import { eq } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { accessKeys } from './db/schema.js';
import { HttpError } from './errors.js';
import { newId } from './ids.js';

const PREFIX = 'virage_';
/** Often enough to see whether a key is still in use. */
const LAST_USED_STEP_MS = 60 * 60 * 1000;

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');

export const toKeyDto = ({ id, name, createdAt, lastUsedAt }: typeof accessKeys.$inferSelect): AccessKey => ({ id, name, createdAt, lastUsedAt });

export function createAccessKey(orm: Orm, name: string): CreatedAccessKey {
  const secret = PREFIX + randomBytes(32).toString('base64url');
  const row = orm.insert(accessKeys).values({ id: newId(), name, secretHash: hash(secret) }).returning().get();
  return { ...toKeyDto(row), secret };
}

/** Checks the header `Authorization: Bearer …` or answers with 401. */
export function requireAccessKey(orm: Orm, authorization: string | undefined): void {
  const secret = /^Bearer (\S+)$/i.exec(authorization ?? '')?.[1];
  const key = secret && orm.select().from(accessKeys).where(eq(accessKeys.secretHash, hash(secret))).get();
  if (!key) throw new HttpError(401, 'access key required');
  if (key.lastUsedAt && Date.now() - Date.parse(key.lastUsedAt) < LAST_USED_STEP_MS) return;
  orm.update(accessKeys).set({ lastUsedAt: new Date().toISOString() }).where(eq(accessKeys.id, key.id)).run();
}
