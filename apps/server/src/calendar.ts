import type { DueItem } from './due.js';

const MAX_LINE_BYTES = 75;

const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const dateValue = (iso: string) => iso.slice(0, 10).replaceAll('-', '');
const timestamp = (iso: string) => iso.replace(/\.\d+/, '').replace(/[-:]/g, '');

function nextDay(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

/** Splits a line after 75 bytes, never inside of a character; the parts continue after a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = '';
  for (const char of line) {
    if (Buffer.byteLength(part + char) > MAX_LINE_BYTES) {
      parts.push(part);
      part = ' ';
    }
    part += char;
  }
  return [...parts, part].join('\r\n');
}

function event({ id, kind, title, vehicleLabel, due, path, updatedAt }: DueItem & { due: { nextDate: string } }, appUrl: string | undefined): string[] {
  const summary = kind === 'document' ? `${title} läuft ab` : title;
  const mileage = due.nextKm === null ? [] : [`oder bei ${due.nextKm.toLocaleString('de-DE')} km`];
  return [
    'BEGIN:VEVENT',
    `UID:${id}@virage`,
    `DTSTAMP:${timestamp(updatedAt)}`,
    `DTSTART;VALUE=DATE:${dateValue(due.nextDate)}`,
    `DTEND;VALUE=DATE:${dateValue(nextDay(due.nextDate))}`,
    `SUMMARY:${escapeText(`${summary} · ${vehicleLabel}`)}`,
    ...mileage.map((text) => `DESCRIPTION:${escapeText(text)}`),
    ...(appUrl ? [`URL:${appUrl}${path}`] : []),
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ];
}

/** iCalendar feed (RFC 5545) with an all-day event for everything that is due on a date. */
export function buildCalendar(items: DueItem[], appUrl?: string): string {
  const dated = items.flatMap((item) => (item.due.nextDate === null ? [] : [{ ...item, due: { ...item.due, nextDate: item.due.nextDate } }]));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Virage//Virage//DE',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Virage',
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
    ...dated.flatMap((item) => event(item, appUrl)),
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join('');
}
