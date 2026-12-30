import { type CostSummary, dayOf, type ServiceType } from '@virage/shared';
import { eq } from 'drizzle-orm';
import type { Orm } from './db/client.js';
import { type FixedCostRow, fixedCosts, fuelEntries, type FuelEntryRow, type PartRow, parts, serviceEntries, type ServiceEntryRow } from './db/schema.js';
import { paymentDates } from './fixedCosts.js';

export interface Expenses {
  service: Pick<ServiceEntryRow, 'date' | 'type' | 'costCents'>[];
  parts: Pick<PartRow, 'status' | 'priceCents' | 'quantity' | 'installedAt' | 'createdAt'>[];
  fixed: Pick<FixedCostRow, 'amountCents' | 'intervalMonths' | 'startsOn' | 'endsOn'>[];
  fuel: Pick<FuelEntryRow, 'date' | 'totalCents'>[];
}

type Kind = 'serviceCents' | 'partsCents' | 'fixedCents' | 'fuelCents';

/**
 * Service and fuel by the date of the entry, parts (ordered or installed) by install date, else creation date,
 * fixed costs by due date.
 */
export function summarizeCosts({ service, parts, fixed, fuel }: Expenses, today: string): CostSummary {
  const total = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };
  const years = new Map<number, typeof total>();
  const types = new Map<ServiceType, number>();
  const add = (kind: Kind, date: string, cents: number) => {
    if (cents === 0) return;
    const year = Number(date.slice(0, 4));
    const ofYear = years.get(year) ?? { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };
    years.set(year, ofYear);
    for (const sum of [total, ofYear]) {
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

  return {
    totalServiceCents: total.serviceCents,
    totalPartsCents: total.partsCents,
    totalFixedCents: total.fixedCents,
    totalFuelCents: total.fuelCents,
    totalCents: total.totalCents,
    byYear: [...years.entries()].sort(([a], [b]) => b - a).map(([year, sums]) => ({ year, ...sums })),
    byServiceType: [...types.entries()].sort(([, a], [, b]) => b - a).map(([type, cents]) => ({ type, cents })),
  };
}

/** What one vehicle has cost so far, or all of them. The one source for every page and for other systems. */
export function readCosts(orm: Orm, today: string, vehicleId?: string): CostSummary {
  const of = (table: typeof serviceEntries | typeof parts | typeof fixedCosts | typeof fuelEntries) => (vehicleId === undefined ? undefined : eq(table.vehicleId, vehicleId));
  return summarizeCosts(
    {
      service: orm.select().from(serviceEntries).where(of(serviceEntries)).all(),
      parts: orm.select().from(parts).where(of(parts)).all(),
      fixed: orm.select().from(fixedCosts).where(of(fixedCosts)).all(),
      fuel: orm.select().from(fuelEntries).where(of(fuelEntries)).all(),
    },
    today,
  );
}
