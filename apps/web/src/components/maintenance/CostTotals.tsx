import { COST_KINDS, costOf, totalSpending } from '../../lib/costs';
import { formatEuro } from '../../lib/money';
import { type CostSummary, SERVICE_TYPE_LABELS } from '../../lib/types';
import { Metrics } from '../Metrics';

/** What was spent in all years together, and the most expensive services. */
export function CostTotals({ costs }: { costs: CostSummary }) {
  const total = totalSpending(costs);
  return (
    <>
      <Metrics
        items={[
          { label: 'Gesamt', value: formatEuro(total.totalCents) },
          ...COST_KINDS.toReversed().map(({ name, label }) => ({ label, value: formatEuro(costOf(total, name)) })),
        ]}
      />
      {costs.byServiceType.length > 0 && (
        <p className="muted">
          Am teuersten:{' '}
          {costs.byServiceType
            .slice(0, 3)
            .map(({ type, cents }) => `${SERVICE_TYPE_LABELS[type]} ${formatEuro(cents)}`)
            .join(', ')}
        </p>
      )}
    </>
  );
}
