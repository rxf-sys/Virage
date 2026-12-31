const pad = (value: number) => String(value).padStart(2, '0');

/** A moment as the clock on the wall shows it, without a time zone: 2026-12-29T00:05:09. */
export const localIso = (moment: Date): string =>
  `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}T${pad(moment.getHours())}:${pad(moment.getMinutes())}:${pad(moment.getSeconds())}`;

/** The date where the user is; the server takes the time zone from `TZ`. */
export const todayIso = (now = new Date()): string => localIso(now).slice(0, 10);

/** The day of a date, a local time or a stored timestamp. Timestamps are in UTC, where it may still be yesterday. */
export const dayOf = (iso: string): string => (iso.endsWith('Z') ? todayIso(new Date(iso)) : iso.slice(0, 10));

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const addDays = (day: string, days: number): string => new Date(Date.parse(day.slice(0, 10)) + days * MS_PER_DAY).toISOString().slice(0, 10);
