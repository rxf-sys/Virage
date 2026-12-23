import { motion, useReducedMotion } from 'motion/react';
import { formatEuro } from '../../lib/money';
import { type CostSummary, SERVICE_TYPE_LABELS } from '../../lib/types';
import { DURATION, EASE_OUT, STAGGER } from '../../lib/motion';
import { EmptyNote } from '../EmptyState';
import { Metrics } from '../Metrics';

const yearTotal = (y: CostSummary['byYear'][number]) => y.serviceCents + y.partsCents + y.fixedCents;

/** Totals, a bar per year (service, parts and fixed costs) and the most expensive service types. */
export function CostOverview({ costs }: { costs: CostSummary }) {
  const reduceMotion = useReducedMotion();
  const total = costs.totalServiceCents + costs.totalPartsCents + costs.totalFixedCents;
  const max = Math.max(1, ...costs.byYear.map(yearTotal));
  if (total === 0) return <EmptyNote icon="value">Noch keine Kosten erfasst.</EmptyNote>;
  return (
    <div className="costs">
      <Metrics
        items={[
          { label: 'Gesamt', value: formatEuro(total), note: 'ohne Kraftstoff' },
          { label: 'Wartung', value: formatEuro(costs.totalServiceCents) },
          { label: 'Teile', value: formatEuro(costs.totalPartsCents) },
          { label: 'Fixkosten', value: formatEuro(costs.totalFixedCents) },
        ]}
      />
      <ul className="cost-years" aria-label="Kosten pro Jahr">
        {costs.byYear.map((y, index) => (
          <li key={y.year} className="cost-year">
            <span className="cost-year__label">{y.year}</span>
            <div className="cost-year__bar" aria-hidden="true">
              <motion.span
                className="cost-year__service"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(y.serviceCents / max) * 100}%` }}
                transition={{ duration: DURATION.slow, delay: index * STAGGER, ease: EASE_OUT }}
              />
              <motion.span
                className="cost-year__parts"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(y.partsCents / max) * 100}%` }}
                transition={{ duration: DURATION.slow, delay: index * STAGGER + DURATION.fast, ease: EASE_OUT }}
              />
              <motion.span
                className="cost-year__fixed"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${(y.fixedCents / max) * 100}%` }}
                transition={{ duration: DURATION.slow, delay: index * STAGGER + DURATION.fast, ease: EASE_OUT }}
              />
            </div>
            <span className="cost-year__value">
              {formatEuro(yearTotal(y))}
              <span className="visually-hidden">
                {' '}
                (Wartung {formatEuro(y.serviceCents)}, Teile {formatEuro(y.partsCents)}, Fixkosten {formatEuro(y.fixedCents)})
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="budget__legend">
        <span>
          <i className="budget__dot budget__dot--spent" /> Wartung
        </span>
        <span>
          <i className="budget__dot budget__dot--planned" /> Teile
        </span>
        <span>
          <i className="budget__dot budget__dot--fixed" /> Fixkosten
        </span>
        {costs.byServiceType.slice(0, 3).map((t) => (
          <span key={t.type}>
            {SERVICE_TYPE_LABELS[t.type]} {formatEuro(t.cents)}
          </span>
        ))}
      </div>
    </div>
  );
}
