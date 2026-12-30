import type { CSSProperties } from 'react';
import { formatEuro } from '../../lib/money';
import { type CostSummary, SERVICE_TYPE_LABELS } from '../../lib/types';
import { EmptyNote } from '../EmptyState';
import { Metrics } from '../Metrics';

/** In the order in which their colours are told apart best. */
const KINDS = [
  { name: 'parts', label: 'Teile' },
  { name: 'service', label: 'Wartung' },
  { name: 'fuel', label: 'Kraftstoff' },
  { name: 'fixed', label: 'Fixkosten' },
] as const;

/** Totals, a bar per year and the most expensive service types. */
export function CostOverview({ costs }: { costs: CostSummary }) {
  if (costs.totalCents === 0) return <EmptyNote icon="value">Noch keine Kosten erfasst.</EmptyNote>;
  const totals = { parts: costs.totalPartsCents, service: costs.totalServiceCents, fuel: costs.totalFuelCents, fixed: costs.totalFixedCents };
  const max = Math.max(1, ...costs.byYear.map((y) => y.totalCents));
  return (
    <div className="costs">
      <Metrics
        items={[{ label: 'Gesamt', value: formatEuro(costs.totalCents) }, ...KINDS.map(({ name, label }) => ({ label, value: formatEuro(totals[name]) }))]}
      />
      <div className="legend">
        {KINDS.map(({ name, label }) => (
          <span key={name}>
            <i className={`legend__mark cost--${name}`} />
            {label}
          </span>
        ))}
      </div>
      <ul className="cost-years" aria-label="Kosten pro Jahr">
        {costs.byYear.map((y, index) => (
          <li key={y.year} className="cost-year" style={{ '--index': index } as CSSProperties}>
            <span className="cost-year__label">{y.year}</span>
            <div className="cost-year__bar" aria-hidden="true">
              {KINDS.filter(({ name }) => y[`${name}Cents`] > 0).map(({ name }) => (
                <span key={name} className={`cost--${name}`} style={{ width: `${(y[`${name}Cents`] / max) * 100}%` }} />
              ))}
            </div>
            <span className="cost-year__value">
              {formatEuro(y.totalCents)}
              <span className="visually-hidden"> ({KINDS.map(({ name, label }) => `${label} ${formatEuro(y[`${name}Cents`])}`).join(', ')})</span>
            </span>
          </li>
        ))}
      </ul>
      {costs.byServiceType.length > 0 && (
        <p className="muted">
          Am teuersten:{' '}
          {costs.byServiceType
            .slice(0, 3)
            .map((t) => `${SERVICE_TYPE_LABELS[t.type]} ${formatEuro(t.cents)}`)
            .join(', ')}
        </p>
      )}
    </div>
  );
}
