import { type CostSummary, dayOf, type GarageCosts, type ServiceType, type Spending, type VehicleCosts } from '@virage/shared';
import { asc, eq } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import {
  type FixedCostRow,
  fixedCosts,
  fuelEntries,
  type FuelEntryRow,
  type PartRow,
  parts,
  serviceEntries,
  type ServiceEntryRow,
  vehicles,
} from './db/schema.js';
import { computeRunningCosts, paymentDates } from './fixedCosts.js';
import { vehicleTag } from './routes/vehicles.js';

export interface Expenses {
  service: Pick<ServiceEntryRow, 'date' | 'type' | 'costCents'>[];
  parts: Pick<PartRow, 'status' | 'priceCents' | 'quantity' | 'installedAt' | 'createdAt'>[];
  fixed: Pick<FixedCostRow, 'amountCents' | 'intervalMonths' | 'startsOn' | 'endsOn'>[];
  fuel: Pick<FuelEntryRow, 'date' | 'totalCents'>[];
}

type Kind = Exclude<keyof Spending, 'totalCents'>;

const NOTHING: Spending = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };

/**
 * Service and fuel by the date of the entry, parts (ordered or installed) by install date, else creation date,
 * fixed costs by due date.
 */
export function summarizeCosts({ service, parts, fixed, fuel }: Expenses, today: string): CostSummary {
  const total = { ...NOTHING };
  // By "2026" and by "2026-03".
  const periods = new Map<string, Spending>();
  const types = new Map<ServiceType, number>();
  const add = (kind: Kind, date: string, cents: number) => {
    if (cents === 0) return;
    const own = [date.slice(0, 4), date.slice(0, 7)].map((period) => {
      const sum = periods.get(period) ?? { ...NOTHING };
      periods.set(period, sum);
      return sum;
    });
    for (const sum of [total, ...own]) {
      sum[kind] += cents;
      sum.totalCents += cents;
    }
  };

  for (const { date, type, costCents } of service) {
    add('serviceCents', date, costCents ?? 0);
    if (costCents) types.set(type, (types.get(type) ?? 0) + costCents);
  }
  for (const { status, priceCents, quantity, installedAt, createdAt } of parts) {
    if (status === 'ordered' || status === 'installed') add('partsCents', installedAt ?? dayOf(createdAt), (priceCents ?? 0) * quantity);
  }
  for (const cost of fixed) {
    for (const date of paymentDates(cost, today)) add('fixedCents', date, cost.amountCents);
  }
  for (const { date, totalCents } of fuel) add('fuelCents', date, totalCents);

  const sorted = [...periods.entries()].sort(([a], [b]) => a.localeCompare(b));
  const byYear = sorted.filter(([period]) => period.length === 4).map(([year, sums]) => ({ year: Number(year), ...sums })).reverse();
  const thisYear = Number(today.slice(0, 4));
  const year = byYear.find((entry) => entry.year <= thisYear)?.year ?? thisYear;

  return {
    totalServiceCents: total.serviceCents,
    totalPartsCents: total.partsCents,
    totalFixedCents: total.fixedCents,
    totalFuelCents: total.fuelCents,
    totalCents: total.totalCents,
    byYear,
    year,
    byMonth: sorted.filter(([period]) => period.startsWith(`${year}-`)).map(([month, sums]) => ({ month: Number(month.slice(5)), ...sums })),
    byServiceType: [...types.entries()].sort(([, a], [, b]) => b - a).map(([type, cents]) => ({ type, cents })),
  };
}

function readExpenses(orm: Orm, vehicleId?: string) {
  const of = (table: typeof serviceEntries | typeof parts | typeof fixedCosts | typeof fuelEntries) => (vehicleId === undefined ? undefined : eq(table.vehicleId, vehicleId));
  return {
    service: orm.select().from(serviceEntries).where(of(serviceEntries)).all(),
    parts: orm.select().from(parts).where(of(parts)).all(),
    fixed: orm.select().from(fixedCosts).where(of(fixedCosts)).all(),
    fuel: orm.select().from(fuelEntries).where(of(fuelEntries)).all(),
  };
}

/** What a vehicle has cost so far. This and the next one are the only sources for every page and for other systems. */
export function readVehicleCosts(orm: Orm, today: string, vehicleId: string): VehicleCosts {
  const expenses = readExpenses(orm, vehicleId);
  return { ...summarizeCosts(expenses, today), running: computeRunningCosts(expenses.fuel, expenses.service, expenses.fixed) };
}

export function readGarageCosts(orm: Orm, today: string): GarageCosts {
  const summary = summarizeCosts(readExpenses(orm), today);
  const byVehicle = orm
    .select()
    .from(vehicles)
    .orderBy(asc(vehicles.createdAt))
    .all()
    .map((vehicle) => {
      const { byYear, running } = readVehicleCosts(orm, today, vehicle.id);
      const { year: _year, ...spending } = byYear.find((entry) => entry.year === summary.year) ?? { year: summary.year, ...NOTHING };
      return { vehicleId: vehicle.id, ...vehicleTag(vehicle), ...spending, running };
    });
  return { ...summary, byVehicle };
}
