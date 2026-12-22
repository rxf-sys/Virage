import { motion, useReducedMotion } from 'motion/react';
import { formatEuro } from '../../lib/money';
import { type CostSummary, SERVICE_TYPE_LABELS } from '../../lib/types';
import { DURATION, EASE_OUT, STAGGER } from '../../lib/motion';

/** Totals, a bar per year (service vs. parts) and the most expensive service types. */
export function CostOverview({ costs }: { costs: CostSummary }) {
  const reduceMotion = useReducedMotion();
  const total = costs.totalServiceCents + costs.totalPartsCents;
  const max = Math.max(1, ...costs.byYear.map((y) => y.serviceCents + y.partsCents));
  if (total === 0) return <p className="muted">Noch keine Kosten erfasst.</p>;
  return (
    <div className="costs">
      <div className="costs__totals">
        <div>
          <span className="label">Gesamt</span>
          <strong>{formatEuro(total)}</strong>
        </div>
        <div>
          <span className="label">Wartung</span>
          <strong>{formatEuro(costs.totalServiceCents)}</strong>
        </div>
        <div>
          <span className="label">Teile</span>
          <strong>{formatEuro(costs.totalPartsCents)}</strong>
        </div>
      </div>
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
            </div>
            <span className="cost-year__value">
              {formatEuro(y.serviceCents + y.partsCents)}
              <span className="visually-hidden">
                {' '}
                (Wartung {formatEuro(y.serviceCents)}, Teile {formatEuro(y.partsCents)})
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
        {costs.byServiceType.slice(0, 3).map((t) => (
          <span key={t.type}>
            {SERVICE_TYPE_LABELS[t.type]} {formatEuro(t.cents)}
          </span>
        ))}
      </div>
    </div>
  );
}
