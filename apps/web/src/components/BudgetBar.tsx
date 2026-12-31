import { formatEuro } from '../lib/money';
import { StatusText } from './StatusPill';

interface Budget {
  spentCents: number;
  totalCents: number;
  budgetCents: number | null;
}

const isOver = ({ totalCents, budgetCents }: Budget) => budgetCents !== null && totalCents > budgetCents;

const plannedLook = (budget: Budget) => (isOver(budget) ? 'cost--over' : 'cost--planned');

/** Only the bar; what it shows also has to be in the text next to it. */
export function BudgetTrack(budget: Budget) {
  const { spentCents, totalCents, budgetCents } = budget;
  const scale = Math.max(budgetCents ?? 0, totalCents, 1);
  const width = (cents: number) => ({ width: `${(cents / scale) * 100}%` });
  return (
    <span className="budget__track" aria-hidden="true">
      {spentCents > 0 && <span className="cost--parts" style={width(spentCents)} />}
      {totalCents > spentCents && <span className={plannedLook(budget)} style={width(totalCents - spentCents)} />}
    </span>
  );
}

/** Spent and planned cost relative to the budget (or to the planned total without a budget). */
export function BudgetBar(budget: Budget) {
  const { spentCents, totalCents, budgetCents } = budget;
  return (
    <div className="budget">
      <BudgetTrack {...budget} />
      <div className="legend">
        <span>
          <i className="legend__mark cost--parts" />
          Ausgegeben {formatEuro(spentCents)}
        </span>
        <span>
          <i className={`legend__mark ${plannedLook(budget)}`} />
          Geplant {formatEuro(totalCents)}
        </span>
        {budgetCents !== null && <span>Budget {formatEuro(budgetCents)}</span>}
        {budgetCents !== null && isOver(budget) && <StatusText status="alert" label={`${formatEuro(totalCents - budgetCents)} drüber`} />}
      </div>
    </div>
  );
}
