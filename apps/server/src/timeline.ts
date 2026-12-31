import { dayOf, type Timeline, type TimelineEntry } from '@virage/shared';
import { and, eq } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { codingScans, logs, parts, serviceEntries, type VehicleRow } from './db/schema.js';
import { kmPerMonth, mileageAt, readReadings } from './mileage.js';

/** Everything with a day in the past of a vehicle. The mileage is null as long as nobody wrote it down. */
function readEvents(orm: Orm, vehicle: VehicleRow): Omit<TimelineEntry, 'estimated'>[] {
  const { id: vehicleId, purchaseDate, purchasePriceCents } = vehicle;
  const page = `/vehicles/${vehicleId}`;
  const service = orm.select().from(serviceEntries).where(eq(serviceEntries.vehicleId, vehicleId)).all();
  const installed = orm.select().from(parts).where(and(eq(parts.vehicleId, vehicleId), eq(parts.status, 'installed'))).all();
  const scans = orm
    .select({ id: codingScans.id, scannedAt: codingScans.scannedAt, createdAt: codingScans.createdAt, mileageKm: codingScans.mileageKm })
    .from(codingScans)
    .where(eq(codingScans.vehicleId, vehicleId))
    .all();
  const recordings = orm
    .select({ id: logs.id, title: logs.title, recordedAt: logs.recordedAt, createdAt: logs.createdAt })
    .from(logs)
    .where(eq(logs.vehicleId, vehicleId))
    .all();

  return [
    ...(purchaseDate === null
      ? []
      : [{ kind: 'purchase' as const, id: 'purchase', title: 'Kauf', detail: null, date: purchaseDate, mileageKm: null, costCents: purchasePriceCents, path: `${page}?tab=build` }]),
    ...service.map(({ id, title, workshop, date, mileageKm, costCents }) => {
      return { kind: 'service' as const, id, title, detail: workshop, date, mileageKm, costCents, path: `${page}?tab=service` };
    }),
    ...installed.map((part) => ({
      kind: 'part' as const,
      id: part.id,
      title: part.name,
      detail: [part.brand, part.partNumber].filter(Boolean).join(' ') || null,
      date: dayOf(part.installedAt ?? part.createdAt),
      mileageKm: part.installedMileageKm,
      costCents: part.priceCents === null ? null : part.priceCents * part.quantity,
      path: `/projects/${part.projectId}`,
    })),
    ...scans.map(({ id, scannedAt, createdAt, mileageKm }) => ({
      kind: 'measurement' as const, id, title: 'Auto-Scan', detail: null, date: dayOf(scannedAt ?? createdAt), mileageKm, costCents: null, path: `${page}/codings/${id}`,
    })),
    ...recordings.map(({ id, title, recordedAt, createdAt }) => ({
      kind: 'measurement' as const, id, title, detail: null, date: dayOf(recordedAt ?? createdAt), mileageKm: null, costCents: null, path: `/logs/${id}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** The past of a vehicle along its odometer, and how fast that moves. */
export function readTimeline(orm: Orm, vehicle: VehicleRow, today: string): Timeline {
  const readings = readReadings(orm, vehicle);
  const entries = readEvents(orm, vehicle).map((event) => {
    return { ...event, mileageKm: event.mileageKm ?? mileageAt(readings, event.date), estimated: event.mileageKm === null };
  });
  const years: Timeline['years'] = [];
  for (let year = Number((entries[0]?.date ?? today).slice(0, 4)) + 1; year <= Number(today.slice(0, 4)); year++) {
    const mileageKm = mileageAt(readings, `${year}-01-01`);
    if (mileageKm !== null) years.push({ year, mileageKm });
  }
  return { entries, years, readingDate: readings.at(-1)?.date ?? null, kmPerMonth: kmPerMonth(readings, today) };
}
