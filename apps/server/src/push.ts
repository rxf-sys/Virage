import type { PushMessage } from '@virage/shared';
import { eq } from 'drizzle-orm';
import { generateVAPIDKeys, sendNotification } from 'web-push';
import type { Orm } from './db/client.js';
import { type PushDeviceRow, pushDevices } from './db/schema.js';
import { readSetting, writeSetting } from './settings.js';

/** Contact that push services require. It names the software, so that they learn nothing about this installation. */
const SUBJECT = 'https://github.com/rxf-sys/virage';
/** How long a push service keeps a message for a device that is switched off. */
const TTL_SECONDS = 3 * 24 * 60 * 60;
const TIMEOUT_MS = 15_000;
/** Answers of a push service for a subscription that has ended. */
const GONE = [404, 410];

/** The push services of the browsers. Only these, so that nobody can make the server call other addresses. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'web.push.apple.com', 'updates.push.services.mozilla.com', '.notify.windows.com'];

export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username } = new URL(endpoint);
  return protocol === 'https:' && port === '' && username === '' && PUSH_HOSTS.some((host) => (host.startsWith('.') ? hostname.endsWith(host) : hostname === host));
}

export interface PushKeys {
  publicKey: string;
  privateKey: string;
}

/** Key pair this server signs its messages with, made when it is first needed. */
export function pushKeys(orm: Orm): PushKeys {
  const stored = readSetting(orm, 'pushKeys');
  if (stored) return JSON.parse(stored) as PushKeys;
  const keys = generateVAPIDKeys();
  writeSetting(orm, 'pushKeys', JSON.stringify(keys));
  return keys;
}

/** Hands an encrypted message to the push service of a device. */
export type PushSender = (device: PushDeviceRow, payload: string, keys: PushKeys) => Promise<unknown>;

export const sendWebPush: PushSender = (device, payload, keys) =>
  sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
    vapidDetails: { subject: SUBJECT, ...keys },
    TTL: TTL_SECONDS,
    timeout: TIMEOUT_MS,
  });

export type PushResult = 'sent' | 'gone';

/** Sends to one device. One that no longer takes messages is removed; other failures are thrown. */
export async function pushTo(orm: Orm, send: PushSender, device: PushDeviceRow, message: PushMessage): Promise<PushResult> {
  try {
    await send(device, JSON.stringify(message), pushKeys(orm));
    return 'sent';
  } catch (error) {
    if (!GONE.includes((error as { statusCode?: number }).statusCode ?? 0)) throw error;
    orm.delete(pushDevices).where(eq(pushDevices.id, device.id)).run();
    return 'gone';
  }
}
