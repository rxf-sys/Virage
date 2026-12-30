import { backupAlert, type BackupStatus, describeDue, type DueInfo, type PushMessage, todayIso } from '@virage/shared';
import type { Orm } from './db/client.js';
import { dueNotices, pushDevices } from './db/schema.js';
import { type DueItem, listDueItems } from './due.js';
import { type PushSender, pushTo } from './push.js';
import { readSetting, writeSetting } from './settings.js';
import { callWebhook, type WebhookMessage, type WebhookSender, webhooksFor } from './webhooks.js';

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** Nobody wants to hear about an oil change at night (server time). */
const FIRST_HOUR = 9;
const LAST_HOUR = 20;
const LAST_WEEK_DAYS = 7;
/** How often to tell about backups that keep failing. */
const BACKUP_NOTICE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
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

const isNight = (now: Date) => now.getHours() < FIRST_HOUR || now.getHours() > LAST_HOUR;

/** Sends to all devices. Returns whether one of them took it. */
async function pushToAll(orm: Orm, sendPush: PushSender, message: PushMessage, log: Pick<NoticeLog, 'error'>): Promise<boolean> {
  const devices = orm.select().from(pushDevices).all();
  const results = await Promise.allSettled(devices.map((device) => pushTo(orm, sendPush, device, message)));
  results.forEach((result, i) => {
    if (result.status === 'rejected') log.error({ err: result.reason as unknown, device: devices[i]!.name }, 'notification failed');
  });
  return results.some((result) => result.status === 'fulfilled' && result.value === 'sent');
}

/**
 * Tells all devices and webhooks about what became due since the last time. When none of them could be reached, the next
 * check tries again. Returns the number of items it told about.
 */
export async function sendDueNotices(orm: Orm, { sendPush, sendWebhook }: NoticeSenders, now: Date, log: NoticeLog): Promise<number> {
  const hooks = webhooksFor(orm, 'due');
  const hasDevices = orm.select({ id: pushDevices.id }).from(pushDevices).get() !== undefined;
  if ((!hasDevices && hooks.length === 0) || isNight(now)) return 0;

  const known = new Map(orm.select().from(dueNotices).all().map((row) => [row.itemId, row.stage]));
  const current = listDueItems(orm, todayIso(now)).flatMap((item) => {
    const stage = stageOf(item.due);
    return stage ? [{ item, stage }] : [];
  });
  const news = current.filter(({ item, stage }) => known.get(item.id) !== stage);

  if (news.length > 0) {
    const items = news.map(({ item }) => item);
    const [reachedDevice, problems] = await Promise.all([
      pushToAll(orm, sendPush, composeNotice(items), log),
      Promise.all(hooks.map((hook) => callWebhook(orm, sendWebhook, hook, composeDueEvent(items)))),
    ]);
    if (!reachedDevice && !problems.includes(null)) return 0;
  }
  // Items that are no longer due drop out, so they are announced again next time.
  orm.transaction((tx) => {
    tx.delete(dueNotices).run();
    if (current.length > 0) tx.insert(dueNotices).values(current.map(({ item, stage }) => ({ itemId: item.id, stage }))).run();
  });
  return news.length;
}

/** Tells all devices that the backups fail: once when it begins, then every week until they work again. */
export async function sendBackupNotice(orm: Orm, sendPush: PushSender, status: BackupStatus, now: Date, log: Pick<NoticeLog, 'error'>): Promise<boolean> {
  const alert = backupAlert(status);
  if (!alert || isNight(now)) return false;
  const last = JSON.parse(readSetting(orm, 'backupNotice') ?? 'null') as { since: string; sentAt: string } | null;
  if (last?.since === alert.since && now.getTime() - Date.parse(last.sentAt) < BACKUP_NOTICE_INTERVAL_MS) return false;

  if (!(await pushToAll(orm, sendPush, { title: alert.title, body: alert.text, path: '/settings' }, log))) return false;
  writeSetting(orm, 'backupNotice', JSON.stringify({ since: alert.since, sentAt: now.toISOString() }));
  return true;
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
