import type { FuelInterval, FuelStats } from '@virage/shared';
import type { FuelEntryRow } from './db/schema.js';

type FuelInput = Pick<FuelEntryRow, 'id' | 'date' | 'mileageKm' | 'volumeMl' | 'totalCents' | 'fullTank'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Orders fills by odometer, then by date for equal readings. */
export const compareFuel = (a: FuelInput, b: FuelInput) => a.mileageKm - b.mileageKm || a.date.localeCompare(b.date);

/**
 * Full-tank method: the fuel added from one full fill up to and including the next full fill
 * was burned over the distance between them. Partial fills only add volume. Fills before the
 * first full fill cannot be attributed to a distance and are ignored for consumption.
 */
export function computeFuelStats(rows: FuelInput[]): FuelStats {
  const sorted = [...rows].sort(compareFuel);
  const intervals: FuelInterval[] = [];
  let anchor: FuelInput | null = null;
  let pendingMl = 0;
  let pendingCents = 0;
  for (const row of sorted) {
    if (anchor) {
      pendingMl += row.volumeMl;
      pendingCents += row.totalCents;
    }
    if (!row.fullTank) continue;
    if (anchor && row.mileageKm > anchor.mileageKm) {
      const distanceKm = row.mileageKm - anchor.mileageKm;
      intervals.push({
        entryId: row.id,
        distanceKm,
        volumeMl: pendingMl,
        totalCents: pendingCents,
        litresPer100Km: round2(pendingMl / 1000 / distanceKm * 100),
      });
    }
    anchor = row;
    pendingMl = 0;
    pendingCents = 0;
  }

  const totalVolumeMl = sorted.reduce((sum, r) => sum + r.volumeMl, 0);
  const totalCents = sorted.reduce((sum, r) => sum + r.totalCents, 0);
  const distanceKm = sorted.length > 1 ? sorted.at(-1)!.mileageKm - sorted[0]!.mileageKm : 0;
  const intervalKm = intervals.reduce((sum, i) => sum + i.distanceKm, 0);
  const intervalMl = intervals.reduce((sum, i) => sum + i.volumeMl, 0);
  // The first fill paid for fuel driven before the log started, so it is left out of €/km.
  const drivenCents = totalCents - (sorted[0]?.totalCents ?? 0);

  return {
    entryCount: sorted.length,
    totalVolumeMl,
    totalCents,
    distanceKm,
    avgLitresPer100Km: intervalKm > 0 ? round2(intervalMl / 1000 / intervalKm * 100) : null,
    centsPerKm: distanceKm > 0 ? round2(drivenCents / distanceKm) : null,
    avgCentsPerLitre: totalVolumeMl > 0 ? round2(totalCents / (totalVolumeMl / 1000)) : null,
    intervals,
  };
}
