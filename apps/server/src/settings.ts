import { eq } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { settings } from './db/schema.js';

export type SettingKey = (typeof settings.key.enumValues)[number];

export const readSetting = (orm: Orm, key: SettingKey): string | undefined => orm.select().from(settings).where(eq(settings.key, key)).get()?.value;

export function writeSetting(orm: Orm, key: SettingKey, value: string): void {
  orm.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } }).run();
}

export function removeSetting(orm: Orm, key: SettingKey): void {
  orm.delete(settings).where(eq(settings.key, key)).run();
}
