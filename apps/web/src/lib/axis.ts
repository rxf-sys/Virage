import { formatMonth } from './format';

const CHARACTER_WIDTH = 7.6;

/** About as wide as a text in the size of the charts. It decides what there is room for, so it is rather too large. */
export const textWidth = (text: string) => Math.ceil(text.length * CHARACTER_WIDTH);

/** About as many steps as a chart has room for. */
const STEPS = 4;

/** Without what adding fractions leaves behind, such as 0.30000000000000004. */
const clean = (value: number) => Number(value.toPrecision(12));

/** Round numbers for a vertical axis, from the last one below `min` to the first one that holds `max`. */
export function ticksBetween(min: number, max: number): number[] {
  if (min === max) return ticksBetween(Math.max(0, min - 0.5), max + 0.5);
  const raw = (max - min) / STEPS;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw)! * power;
  const first = Math.floor(clean(min / step));
  const last = Math.ceil(clean(max / step));
  return Array.from({ length: last - first + 1 }, (_, i) => clean((first + i) * step));
}

/** German labels, all with the same number of decimals. */
export function tickLabels(ticks: number[]): string[] {
  const decimals = Math.max(...ticks.map((tick) => (String(tick).split('.')[1] ?? '').length));
  const format = new Intl.NumberFormat('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return ticks.map((tick) => format.format(tick));
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Position of a day on a time axis. */
export const dayNumber = (date: string) => Date.parse(date) / MS_PER_DAY;

/** The first step that leaves no more than `limit` of these numbers. */
const fitting = (numbers: number[], steps: number[], limit: number) =>
  steps.map((step) => numbers.filter((n) => n % step === 0)).find((rest) => rest.length <= limit) ?? [];

/** Marks for a time axis between two days: the starts of the years, or of the months as long as there are not two years. */
export function dateTicks(from: string, to: string, limit: number): { date: string; label: string }[] {
  const year = Number(from.slice(0, 4));
  // Months since January of the first year.
  const months = Array.from({ length: (Number(to.slice(0, 4)) - year + 1) * 12 }, (_, i) => i);
  const day = (month: number) => `${year + Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}-01`;
  const within = months.filter((month) => day(month) >= from && day(month) <= to);
  const years = within.filter((month) => month % 12 === 0).map((month) => year + month / 12);
  if (years.length > 1) return fitting(years, [1, 2, 5, 10, 20], limit).map((y) => ({ date: `${y}-01-01`, label: String(y) }));
  return fitting(within, [1, 2, 3, 6], limit).map((month) => {
    const date = day(month);
    return { date, label: month % 12 === 0 ? date.slice(0, 4) : formatMonth(date).slice(0, 3) };
  });
}
