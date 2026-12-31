import { dayOf, type VehicleValue } from '@virage/shared';

/** Money put into a vehicle up to a date: purchase price, parts (ordered or installed) and service. */
export interface InvestmentInput {
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  parts: { status: string; priceCents: number | null; quantity: number; installedAt: string | null; createdAt: string }[];
  service: { date: string; costCents: number | null }[];
}

interface Expense {
  kind: 'purchaseCents' | 'partsCents' | 'serviceCents';
  /** Null for a purchase on an unknown day. */
  date: string | null;
  cents: number;
}

function expensesOf({ purchasePriceCents, purchaseDate, parts, service }: InvestmentInput): Expense[] {
  return [
    { kind: 'purchaseCents' as const, date: purchaseDate, cents: purchasePriceCents ?? 0 },
    ...parts
      .filter(({ status }) => status === 'ordered' || status === 'installed')
      .map((part) => ({ kind: 'partsCents' as const, date: dayOf(part.installedAt ?? part.createdAt), cents: (part.priceCents ?? 0) * part.quantity })),
    ...service.map(({ date, costCents }) => ({ kind: 'serviceCents' as const, date, cents: costCents ?? 0 })),
  ].filter(({ cents }) => cents > 0);
}

/** Sums the investment; with `until` only what was spent on or before that date counts. */
export function investedUntil(input: InvestmentInput, until?: string): VehicleValue['invested'] {
  const sums = { purchaseCents: 0, partsCents: 0, serviceCents: 0, totalCents: 0 };
  for (const { kind, date, cents } of expensesOf(input)) {
    if (until !== undefined && date !== null && date > until) continue;
    sums[kind] += cents;
    sums.totalCents += cents;
  }
  return sums;
}

/** The invested sum after each day on which something was spent. */
export function investmentSteps(input: InvestmentInput): VehicleValue['investedByDay'] {
  const days = [...new Set(expensesOf(input).flatMap(({ date }) => date ?? []))].sort();
  return days.map((date) => ({ date, totalCents: investedUntil(input, date).totalCents }));
}
