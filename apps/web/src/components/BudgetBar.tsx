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
  const planned = over ? 'cost--over' : 'cost--planned';
  const width = (cents: number) => ({ width: `${Math.min(100, (cents / scale) * 100)}%` });
  return (
    <div className="budget">
      <div
        className="budget__track"
        role="img"
        aria-label={`${formatEuro(spentCents)} ausgegeben, ${formatEuro(totalCents)} geplant${budgetCents !== null ? `, Budget ${formatEuro(budgetCents)}` : ''}`}
      >
        {spentCents > 0 && <span className="cost--parts" style={width(spentCents)} />}
        {totalCents > spentCents && <span className={planned} style={width(totalCents - spentCents)} />}
      </div>
      <div className="legend">
        <span>
          <i className="legend__mark cost--parts" />
          Ausgegeben {formatEuro(spentCents)}
        </span>
        <span>
          <i className={`legend__mark ${planned}`} />
          Geplant {formatEuro(totalCents)}
        </span>
        {budgetCents !== null && <span>Budget {formatEuro(budgetCents)}</span>}
        {over && <StatusText status="alert" label={`${formatEuro(totalCents - budgetCents)} drüber`} />}
      </div>
    </div>
  );
}
