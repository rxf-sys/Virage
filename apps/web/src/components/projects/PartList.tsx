import { formatDate } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { type Part, PART_CATEGORY_LABELS, PART_STATUS_LABELS } from '../../lib/types';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { type ActionItem, ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText, ListValue, useLimit } from '../List';
import { StatusPill, StatusText } from '../StatusPill';
import { Table } from '../Table';

interface PartListProps {
  /** What the parts belong to, for screen readers. */
  label: string;
  parts: Part[];
  limit?: number;
  busy: boolean;
  actionsFor: (part: Part) => ActionItem[];
}

const priceOf = ({ priceCents, quantity }: Part) => (priceCents === null ? '–' : formatEuro(priceCents * quantity));
const nameOf = ({ status, name }: Part) => (status === 'removed' ? <s>{name}</s> : name);
const installedOn = ({ status, installedAt }: Part) => (status === 'installed' && installedAt ? formatDate(installedAt) : null);

/** Parts with their state and price: a table, or a list where there is no room for one. */
export function PartList({ label, parts, limit, busy, actionsFor }: PartListProps) {
  const compact = useCompactLayout();
  const { shown, more } = useLimit(parts, limit);
  const menuOf = (part: Part) => <ActionMenu label={`Aktionen für ${part.name}`} disabled={busy} items={actionsFor(part)} />;

  if (compact) {
    return (
      <>
        <List>
          {shown.map((part) => {
            const { id, category, brand, partNumber, quantity, status, needsApproval } = part;
            const day = installedOn(part);
            return (
              <ListRow
                key={id}
                title={nameOf(part)}
                trailing={
                  <>
                    <StatusPill status={status} label={PART_STATUS_LABELS[status]} />
                    <ListValue>{priceOf(part)}</ListValue>
                  </>
                }
                actions={menuOf(part)}
              >
                <ListText>
                  {[PART_CATEGORY_LABELS[category], brand, partNumber, quantity > 1 && `${quantity} Stück`, day && `verbaut am ${day}`].filter(Boolean).join(' · ')}
                </ListText>
                {needsApproval && (
                  <ListText>
                    <StatusText status="warning" label="Eintragung nötig" />
                  </ListText>
                )}
              </ListRow>
            );
          })}
        </List>
        {more}
      </>
    );
  }

  return (
    <div className="parts">
      <Table label={label}>
        <thead>
          <tr>
            <th scope="col">Teil</th>
            <th scope="col" className="table__minor">
              Kategorie
            </th>
            <th scope="col">Marke oder Teilenummer</th>
            <th scope="col">Status</th>
            <th scope="col" className="num">
              Preis
            </th>
            <th scope="col" className="table__actions">
              <span className="visually-hidden">Aktionen</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((part) => {
            const { id, category, brand, partNumber, quantity, status, needsApproval } = part;
            const day = installedOn(part);
            return (
              <tr key={id}>
                <td className="table__title">
                  {nameOf(part)}
                  {quantity > 1 && <span className="table__note">, {quantity} Stück</span>}
                  {needsApproval && (
                    <span className="table__line">
                      <StatusText status="warning" label="Eintragung nötig" />
                    </span>
                  )}
                </td>
                <td className="table__note table__minor">{PART_CATEGORY_LABELS[category]}</td>
                <td className="table__note">{[brand, partNumber].filter(Boolean).join(', ')}</td>
                <td>
                  <StatusPill status={status} label={PART_STATUS_LABELS[status]} />
                  {day && <span className="table__note"> am&nbsp;{day}</span>}
                </td>
                <td className="num">{priceOf(part)}</td>
                <td className="table__actions">{menuOf(part)}</td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {more}
    </div>
  );
}
