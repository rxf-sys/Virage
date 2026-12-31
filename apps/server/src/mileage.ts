import { addDays, dayOf } from '@virage/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { changes, codingScans, fuelEntries, parts, serviceEntries, type VehicleRow } from './db/schema.js';
import { addMonths, daysBetween } from './maintenance.js';

/** What the odometer showed on a day. */
export interface Reading {
  date: string;
  mileageKm: number;
}

const DAYS_PER_MONTH = 365.25 / 12;
/** The pace comes from the months before the last reading. */
const PACE_MONTHS = 12;
/** Shorter periods say little: one long trip would decide the result. */
const MIN_DAYS = 30;

/**
 * Readings in the order of their days, without those that cannot be right: an odometer never goes back, so the longest
 * run that never goes down is kept. None can be above the current mileage, which entries raise and only the owner lowers.
 */
export function plausibleReadings(readings: Reading[], currentKm: number | null): Reading[] {
  const sorted = readings
    .filter(({ mileageKm }) => currentKm === null || mileageKm <= currentKm)
    .sort((a, b) => a.date.localeCompare(b.date) || a.mileageKm - b.mileageKm)
    .filter(({ date, mileageKm }, i, all) => date !== all[i - 1]?.date || mileageKm !== all[i - 1]?.mileageKm);

  interface Run {
    last: Reading;
    before: Run | undefined;
  }
  // The run of each length that ends with the lowest reading, so that most of what follows can continue it.
  const runs: Run[] = [];
  for (const reading of sorted) {
    const length = runs.findLastIndex(({ last }) => last.mileageKm <= reading.mileageKm) + 1;
    runs[length] = { last: reading, before: runs[length - 1] };
  }
  const kept: Reading[] = [];
  for (let run = runs.at(-1); run; run = run.before) kept.unshift(run.last);
  return kept;
}

/**
 * What the odometer showed on a day: between two readings in proportion to the time, before the first one at the
 * average pace of all. Null if that is unknown, because all readings are from one day.
 */
export function mileageAt(readings: Reading[], date: string): number | null {
  const [first] = readings;
  const last = readings.at(-1);
  if (!first || !last) return null;
  if (date >= last.date) return last.mileageKm;
  const next = readings.findIndex((reading) => reading.date > date);
  const [from, to] = next > 0 ? [readings[next - 1]!, readings[next]!] : [first, last];
  const days = daysBetween(from.date, to.date);
  if (days === 0) return null;
  return Math.max(0, Math.round(from.mileageKm + ((to.mileageKm - from.mileageKm) * daysBetween(from.date, date)) / days));
}

function kmPerDay(readings: Reading[], today: string): number | null {
  const [first] = readings;
  const last = readings.at(-1);
  if (!first || !last || addMonths(last.date, PACE_MONTHS) < today) return null;
  const yearBefore = addMonths(last.date, -PACE_MONTHS);
  const from = first.date > yearBefore ? first.date : yearBefore;
  const days = daysBetween(from, last.date);
  if (days < MIN_DAYS) return null;
  const distanceKm = last.mileageKm - mileageAt(readings, from)!;
  return distanceKm > 0 ? distanceKm / days : null;
}

/** Null if the last reading is too old or there are too few to tell. */
export function kmPerMonth(readings: Reading[], today: string): number | null {
  const pace = kmPerDay(readings, today);
  return pace === null ? null : Math.round(pace * DAYS_PER_MONTH);
}

/** The day on which the odometer will probably show a mileage; null if that is unknown or in the past. */
export function expectedDate(mileageKm: number, readings: Reading[], today: string): string | null {
  const pace = kmPerDay(readings, today);
  const last = readings.at(-1);
  if (pace === null || !last || mileageKm <= last.mileageKm) return null;
  const date = addDays(last.date, Math.round((mileageKm - last.mileageKm) / pace));
  return date > today ? date : today;
}

/** All plausible readings of a vehicle, from whatever it was entered with. */
export function readReadings(orm: Orm, vehicle: Pick<VehicleRow, 'id' | 'mileageKm'>): Reading[] {
  const entries = [
    ...orm.select({ date: fuelEntries.date, mileageKm: fuelEntries.mileageKm }).from(fuelEntries).where(eq(fuelEntries.vehicleId, vehicle.id)).all(),
    ...orm.select({ date: serviceEntries.date, mileageKm: serviceEntries.mileageKm }).from(serviceEntries).where(eq(serviceEntries.vehicleId, vehicle.id)).all(),
    ...orm.select({ date: parts.installedAt, mileageKm: parts.installedMileageKm }).from(parts).where(eq(parts.vehicleId, vehicle.id)).all(),
    ...orm.select({ date: codingScans.scannedAt, mileageKm: codingScans.mileageKm }).from(codingScans).where(eq(codingScans.vehicleId, vehicle.id)).all(),
  ].flatMap(({ date, mileageKm }) => (date === null || mileageKm === null ? [] : [{ date: dayOf(date), mileageKm }]));

  // An entry also raises the mileage of the vehicle, but maybe days later. The day it was entered with is the right one.
  const known = new Set(entries.map(({ mileageKm }) => mileageKm));
  const typed = orm
    .select({ createdAt: changes.createdAt, mileageKm: sql<number | null>`json_extract(${changes.diff}, '$.mileageKm[1]')` })
    .from(changes)
    .where(and(eq(changes.vehicleId, vehicle.id), eq(changes.entity, 'vehicle')))
    .all()
    .flatMap(({ createdAt, mileageKm }) => (mileageKm === null || known.has(mileageKm) ? [] : [{ date: dayOf(createdAt), mileageKm }]));

  return plausibleReadings([...entries, ...typed], vehicle.mileageKm);
}
