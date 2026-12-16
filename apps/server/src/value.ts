/** Money put into a vehicle up to a date: purchase price, parts (ordered or installed) and service. */
export interface InvestmentInput {
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  parts: { status: string; priceCents: number | null; quantity: number; installedAt: string | null; createdAt: string }[];
  service: { date: string; costCents: number | null }[];
}

export interface Investment {
  purchaseCents: number;
  partsCents: number;
  serviceCents: number;
  totalCents: number;
}

const day = (iso: string) => iso.slice(0, 10);

/** Sums the investment; with `until` only what was spent on or before that date counts. */
export function investedUntil(input: InvestmentInput, until?: string): Investment {
  const counts = (date: string | null) => until === undefined || date === null || day(date) <= until;
  const purchaseCents = counts(input.purchaseDate) ? (input.purchasePriceCents ?? 0) : 0;
  const partsCents = input.parts
    .filter((p) => (p.status === 'ordered' || p.status === 'installed') && counts(p.installedAt ?? p.createdAt))
    .reduce((sum, p) => sum + (p.priceCents ?? 0) * p.quantity, 0);
  const serviceCents = input.service.filter((s) => counts(s.date)).reduce((sum, s) => sum + (s.costCents ?? 0), 0);
  return { purchaseCents, partsCents, serviceCents, totalCents: purchaseCents + partsCents + serviceCents };
}
