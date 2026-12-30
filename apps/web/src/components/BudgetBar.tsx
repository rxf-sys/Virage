import { formatEuro } from '../lib/money';
import { StatusText } from './StatusPill';

interface BudgetBarProps {
  spentCents: number;
  totalCents: number;
  budgetCents: number | null;
}

/** Spent and planned cost relative to the budget (or to the planned total without a budget). */
export function BudgetBar({ spentCents, totalCents, budgetCents }: BudgetBarProps) {
  const scale = Math.max(budgetCents ?? 0, totalCents, 1);
  const over = budgetCents !== null && totalCents > budgetCents;
  const pct = (cents: number) => `${Math.min(100, (cents / scale) * 100)}%`;
  return (
    <div className="budget">
      <div
        className={['budget__track', over ? 'budget__track--over' : ''].filter(Boolean).join(' ')}
        role="img"
        aria-label={`${formatEuro(spentCents)} ausgegeben, ${formatEuro(totalCents)} geplant${budgetCents !== null ? `, Budget ${formatEuro(budgetCents)}` : ''}`}
      >
        <span className="budget__planned" style={{ width: pct(totalCents) }} />
        <span className="budget__spent" style={{ width: pct(spentCents) }} />
      </div>
      <div className="budget__legend">
        <span>
          <i className="budget__dot budget__dot--spent" /> Ausgegeben {formatEuro(spentCents)}
        </span>
        <span>
          <i className="budget__dot budget__dot--planned" /> Geplant {formatEuro(totalCents)}
        </span>
        {budgetCents !== null && <span>Budget {formatEuro(budgetCents)}</span>}
        {over && <StatusText status="alert" label={`${formatEuro(totalCents - budgetCents)} drüber`} />}
      </div>
    </div>
  );
}
