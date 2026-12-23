import type { RunningCosts } from '@virage/shared';
import type { FixedCostRow, FuelEntryRow, ServiceEntryRow } from './db/schema.js';
import { computeFuelStats } from './fuel.js';
import { addMonths, daysBetween } from './maintenance.js';

type Payments = Pick<FixedCostRow, 'amountCents' | 'intervalMonths' | 'startsOn' | 'endsOn'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

const DAYS_PER_YEAR = 365.25;
/** Shorter periods say little: one service or fill would decide the result. */
const MIN_DAYS = 30;

const earlier = (a: string, b: string | null) => (b !== null && b < a ? b : a);
const later = (a: string, b: string) => (a > b ? a : b);

/** Days on which the amount was or will have been due, up to and including `until`. */
export function paymentDates({ intervalMonths, startsOn, endsOn }: Payments, until: string): string[] {
  const last = earlier(until, endsOn);
  const dates: string[] = [];
  // Always counted from the start, so that a 31st does not turn into a 28th for good.
  for (let i = 0, date = startsOn; date <= last; i++, date = addMonths(startsOn, i * intervalMonths)) dates.push(date);
  return dates;
}

export const yearlyCents = ({ amountCents, intervalMonths }: Payments) => Math.round((amountCents * 12) / intervalMonths);

/** The share of a period, by days, however the amounts are paid. */
function accruedCents(cost: Payments, from: string, to: string): number {
  const days = daysBetween(later(from, cost.startsOn), earlier(to, cost.endsOn));
  return days > 0 ? (yearlyCents(cost) * days) / DAYS_PER_YEAR : 0;
}

/**
 * What a kilometre costs in service and fixed costs between the first and the last odometer reading of the fuel log
 * and the service book, and in fuel over the distance of the fuel log. Parts are left out: a conversion is no
 * running cost.
 */
export function computeRunningCosts(
  fuel: FuelEntryRow[],
  service: Pick<ServiceEntryRow, 'date' | 'mileageKm' | 'costCents'>[],
  fixed: Payments[],
): RunningCosts | null {
  const readings = [...fuel, ...service]
    .flatMap(({ date, mileageKm }) => (mileageKm === null ? [] : [{ date, mileageKm }]))
    .sort((a, b) => a.date.localeCompare(b.date) || a.mileageKm - b.mileageKm);
  const [first] = readings;
  const last = readings.at(-1);
  if (!first || !last || last.mileageKm <= first.mileageKm || daysBetween(first.date, last.date) < MIN_DAYS) return null;

  const distanceKm = last.mileageKm - first.mileageKm;
  // What was paid at the first reading was for the kilometres before it.
  const serviceCents = service.filter(({ date }) => date > first.date && date <= last.date).reduce((sum, e) => sum + (e.costCents ?? 0), 0);
  const fixedCents = fixed.reduce((sum, cost) => sum + accruedCents(cost, first.date, last.date), 0);
  return {
    from: first.date,
    to: last.date,
    distanceKm,
    serviceCentsPerKm: round2(serviceCents / distanceKm),
    fixedCentsPerKm: round2(fixedCents / distanceKm),
    fuelCentsPerKm: computeFuelStats(fuel).centsPerKm,
  };
}
