import type { WebhookEvent } from '@virage/shared';
import { asc, eq, gt, max, sql } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { changes, vehicles, type WebhookRow, webhooks } from './db/schema.js';
import { vehicleLabel } from './routes/vehicles.js';

const TIMEOUT_MS = 10_000;

export interface WebhookMessage {
  event: WebhookEvent | 'test';
  [detail: string]: unknown;
}

/** Delivers a message to an address; fails unless it was taken. */
export type WebhookSender = (url: string, message: WebhookMessage) => Promise<void>;

export const postWebhook: WebhookSender = async (url, message) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(message),
    // The owner entered this address and no other.
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`answered with status ${response.status}`);
};

function reasonOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // fetch only says "fetch failed"; why is one level below.
  const { cause } = error;
  return cause instanceof Error ? (cause.message || cause.name) : error.message;
}

/** Sends to one address and keeps what came of it for the owner. */
export async function callWebhook(orm: Orm, send: WebhookSender, hook: WebhookRow, message: WebhookMessage): Promise<string | null> {
  const lastError = await send(hook.url, message).then(
    () => null,
    (error: unknown) => reasonOf(error),
  );
  orm.update(webhooks).set({ lastSentAt: new Date().toISOString(), lastError }).where(eq(webhooks.id, hook.id)).run();
  return lastError;
}

export const webhooksFor = (orm: Orm, event: WebhookEvent) =>
  orm
    .select()
    .from(webhooks)
    .orderBy(asc(webhooks.createdAt))
    .all()
    .filter((hook) => hook.events.includes(event));

/** Tells the webhooks what was added to the change log since the last call. */
export function createChangeFeed(orm: Orm, send: WebhookSender) {
  const position = sql<number>`${changes}.rowid`;
  let last = orm.select({ value: max(position) }).from(changes).get()?.value ?? 0;
  let queue = Promise.resolve();

  function deliver() {
    const rows = orm
      .select({ position, change: changes, vehicle: vehicles })
      .from(changes)
      .innerJoin(vehicles, eq(changes.vehicleId, vehicles.id))
      .where(gt(position, last))
      .orderBy(asc(position))
      .all();
    if (rows.length === 0) return;
    last = rows.at(-1)!.position;
    const hooks = webhooksFor(orm, 'change');
    if (hooks.length === 0) return;
    // One after the other, so that they arrive in order. Nobody waits for it.
    queue = queue.then(async () => {
      for (const { change, vehicle } of rows) {
        const { entity, entityId, action, label, diff, createdAt } = change;
        const message = { event: 'change' as const, vehicle: { id: vehicle.id, name: vehicleLabel(vehicle) }, entity, entityId, action, label, diff, createdAt };
        await Promise.all(hooks.map((hook) => callWebhook(orm, send, hook, message)));
      }
    });
  }

  return { deliver, finished: () => queue };
}
