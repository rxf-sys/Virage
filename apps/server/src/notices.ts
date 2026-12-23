import { describeDue, type DueInfo, type PushMessage } from '@virage/shared';
import type { Orm } from './db/client.js';
import { dueNotices, pushDevices } from './db/schema.js';
import { type DueItem, listDueItems } from './due.js';
import { todayIso } from './maintenance.js';
import { type PushSender, pushTo } from './push.js';
import { callWebhook, type WebhookMessage, type WebhookSender, webhooksFor } from './webhooks.js';

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** Nobody wants to hear about an oil change at night (server time). */
const FIRST_HOUR = 9;
const LAST_HOUR = 20;
const LAST_WEEK_DAYS = 7;
/** Lines a notification has room for. */
const MAX_LINES = 4;

export interface NoticeSenders {
  sendPush: PushSender;
  sendWebhook: WebhookSender;
}

export interface NoticeLog {
  info: (details: object, message: string) => void;
  error: (details: object, message: string) => void;
}

/** What a user is told about once each: due soon, due within a week, overdue. A new due point starts over. */
function stageOf(due: DueInfo): string | undefined {
  if (due.status !== 'soon' && due.status !== 'overdue') return undefined;
  const stage = due.status === 'soon' && due.daysLeft !== null && due.daysLeft <= LAST_WEEK_DAYS ? 'week' : due.status;
  return [stage, due.nextDate, due.nextKm].join('|');
}

function headline({ kind, title, due }: DueItem): string {
  if (kind === 'document') return `${title} ${due.status === 'overdue' ? 'ist abgelaufen' : 'läuft bald ab'}`;
  return `${title} ${due.status === 'overdue' ? 'ist überfällig' : 'ist bald fällig'}`;
}

export function composeNotice(items: DueItem[]): PushMessage {
  const [first] = items;
  if (first && items.length === 1) return { title: headline(first), body: `${first.vehicleLabel} · ${describeDue(first.due)}`, path: first.path };
  const lines = items.slice(0, MAX_LINES).map((item) => `${item.title} · ${item.vehicleLabel} · ${describeDue(item.due)}`);
  const rest = items.length - lines.length;
  return { title: `${items.length} Termine brauchen Aufmerksamkeit`, body: [...lines, ...(rest > 0 ? [`und ${rest} weitere`] : [])].join('\n'), path: '/service' };
}

const composeDueEvent = (items: DueItem[]): WebhookMessage => ({
  event: 'due',
  message: composeNotice(items),
  items: items.map(({ kind, title, vehicleId, vehicleLabel, due }) => ({
    kind,
    title,
    vehicle: { id: vehicleId, name: vehicleLabel },
    status: due.status,
    date: due.nextDate,
    daysLeft: due.daysLeft,
    kmLeft: due.kmLeft,
  })),
});

/**
 * Tells all devices and webhooks about what became due since the last time. When none of them could be reached, the next
 * check tries again. Returns the number of items it told about.
 */
export async function sendDueNotices(orm: Orm, { sendPush, sendWebhook }: NoticeSenders, now: Date, log: NoticeLog): Promise<number> {
  const devices = orm.select().from(pushDevices).all();
  const hooks = webhooksFor(orm, 'due');
  if (devices.length + hooks.length === 0 || now.getHours() < FIRST_HOUR || now.getHours() > LAST_HOUR) return 0;

  const known = new Map(orm.select().from(dueNotices).all().map((row) => [row.itemId, row.stage]));
  const current = listDueItems(orm, todayIso()).flatMap((item) => {
    const stage = stageOf(item.due);
    return stage ? [{ item, stage }] : [];
  });
  const news = current.filter(({ item, stage }) => known.get(item.id) !== stage);

  if (news.length > 0) {
    const message = composeNotice(news.map(({ item }) => item));
    const problems = Promise.all(hooks.map((hook) => callWebhook(orm, sendWebhook, hook, composeDueEvent(news.map(({ item }) => item)))));
    const results = await Promise.allSettled(devices.map((device) => pushTo(orm, sendPush, device, message)));
    const reachedHook = (await problems).includes(null);
    results.forEach((result, i) => {
      if (result.status === 'rejected') log.error({ err: result.reason as unknown, device: devices[i]!.name }, 'notification failed');
    });
    if (!reachedHook && !results.some((result) => result.status === 'fulfilled' && result.value === 'sent')) return 0;
  }
  // Items that are no longer due drop out, so they are announced again next time.
  orm.transaction((tx) => {
    tx.delete(dueNotices).run();
    if (current.length > 0) tx.insert(dueNotices).values(current.map(({ item, stage }) => ({ itemId: item.id, stage }))).run();
  });
  return news.length;
}

/** Checks once an hour. Returns a function that ends the checks and waits for a running one. */
export function startDueNotices(orm: Orm, senders: NoticeSenders, log: NoticeLog): () => Promise<void> {
  let running: Promise<void> | undefined;
  const check = () => {
    running ??= sendDueNotices(orm, senders, new Date(), log)
      .then((count) => {
        if (count > 0) log.info({ count }, 'due notices sent');
      })
      .catch((error: unknown) => log.error({ err: error }, 'due notices failed'))
      .finally(() => {
        running = undefined;
      });
  };
  check();
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  return async () => {
    clearInterval(timer);
    await running;
  };
}
