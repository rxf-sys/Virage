import { formatMonth } from './format';
import type { CostSummary, RunningCosts, Spending } from './types';

/** From the bottom of a bar to its top: what comes back every month first. */
export const COST_KINDS = [
  { name: 'fixed', label: 'Fixkosten' },
  { name: 'fuel', label: 'Kraftstoff' },
  { name: 'service', label: 'Wartung' },
  { name: 'parts', label: 'Umbau' },
] as const;

export type CostKind = (typeof COST_KINDS)[number]['name'];

export const costOf = (spending: Spending, kind: CostKind) => spending[`${kind}Cents`];

/** In all years together. */
export const totalSpending = (costs: CostSummary): Spending => ({
  fixedCents: costs.totalFixedCents,
  fuelCents: costs.totalFuelCents,
  serviceCents: costs.totalServiceCents,
  partsCents: costs.totalPartsCents,
  totalCents: costs.totalCents,
});

/** What a kilometre costs. Without the fuel, it would look as if the car cost next to nothing. */
export function describeCostPerKm(running: RunningCosts | null): string | null {
  if (!running || running.fuelCentsPerKm === null) return null;
  return `${Math.round(running.serviceCentsPerKm + running.fixedCentsPerKm + running.fuelCentsPerKm)} ct`;
}

export type CostPeriod = 'months' | 'years';

export interface CostBar extends Spending {
  /** Short enough to stand below the bar. */
  label: string;
  /** Where there is hardly room for that. */
  short: string;
  title: string;
}

const NOTHING: Spending = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };

/** The months of `costs.year`, or all years from the first cost to the last one; also those in which nothing was spent. */
export function costBars(costs: CostSummary, period: CostPeriod): CostBar[] {
  if (period === 'months') {
    return Array.from({ length: 12 }, (_, i) => {
      const title = formatMonth(`${costs.year}-${String(i + 1).padStart(2, '0')}-01`);
      return { ...NOTHING, ...costs.byMonth.find(({ month }) => month === i + 1), label: title.slice(0, 3), short: title.slice(0, 1), title };
    });
  }
  const years = [costs.year, ...costs.byYear.map(({ year }) => year)];
  const first = Math.min(...years);
  return Array.from({ length: Math.max(...years) - first + 1 }, (_, i) => {
    const title = String(first + i);
    return { ...NOTHING, ...costs.byYear.find(({ year }) => year === first + i), label: title, short: title.slice(-2), title };
  });
}
