import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import { formatAmount, isLow } from '../../lib/stock';
import { type PartStatus, type ShoppingItem } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ListValue } from '../List';
import { Section } from '../Section';

const NEXT: Partial<Record<PartStatus, { status: PartStatus; label: string }>> = {
  planned: { status: 'ordered', label: 'Bestellt' },
  ordered: { status: 'installed', label: 'Verbaut' },
};

/** What the parts cost, and how many of them have no price yet. */
function total(items: ShoppingItem[]) {
  const unpriced = items.filter((item) => item.priceCents === null).length;
  const cents = items.reduce((sum, item) => sum + (item.priceCents ?? 0) * item.quantity, 0);
  return [`${items.length} ${items.length === 1 ? 'Teil' : 'Teile'}`, formatEuro(cents), unpriced > 0 && `${unpriced} ohne Preis`].filter(Boolean).join(' · ');
}

/** Parts of all projects that are missing, with the consumables that run low. */
export function ShoppingList() {
  const parts = useQuery(queries.shoppingList());
  const stock = useQuery(queries.stock());
  const planned = parts.data?.filter((item) => item.status === 'planned') ?? [];
  const ordered = parts.data?.filter((item) => item.status === 'ordered') ?? [];
  const low = stock.data?.filter(isLow) ?? [];

  return (
    <>
      <Section title="Zu kaufen" query={parts}>
        {parts.data && stock.data && planned.length === 0 && low.length === 0 && (
          <EmptyNote icon="projects">Nichts zu kaufen. Geplante Teile offener Projekte und knappes Verbrauchsmaterial erscheinen hier.</EmptyNote>
        )}
        {planned.length > 0 && (
          <>
            <p className="muted">{total(planned)}</p>
            <PartRows label="Geplante Teile" items={planned} />
          </>
        )}
        {low.length > 0 && (
          <List label="Knappes Verbrauchsmaterial">
            {low.map((item) => (
              <ListRow key={item.id} overline="Lager" title={[item.brand, item.name].filter(Boolean).join(' ')}>
                <ListText>
                  {[item.partNumber, `noch ${formatAmount(item.amountMilli, item.unit)}, mindestens ${formatAmount(item.minAmountMilli!, item.unit)}`].filter(Boolean).join(' · ')}
                </ListText>
              </ListRow>
            ))}
          </List>
        )}
      </Section>
      {ordered.length > 0 && (
        <Section title="Bestellt">
          <p className="muted">{total(ordered)}</p>
          <PartRows label="Bestellte Teile" items={ordered} />
        </Section>
      )}
    </>
  );
}

function PartRows({ label, items }: { label: string; items: ShoppingItem[] }) {
  const { busy, error, run } = useAction();
  return (
    <>
      {error && <p className="field__error">{error.message}</p>}
      <List label={label}>
        {items.map((item) => {
          const next = NEXT[item.status];
          return (
            <ListRow
              key={item.id}
              overline={
                <Link to={`/projects/${item.projectId}`}>
                  {item.projectTitle} · {item.vehicleLabel}
                </Link>
              }
              title={item.name}
              trailing={<ListValue>{item.priceCents !== null ? formatEuro(item.priceCents * item.quantity) : '–'}</ListValue>}
              actions={
                next && (
                  <ActionMenu
                    label={`Aktionen für ${item.name}`}
                    disabled={busy}
                    items={[{ label: `Als „${next.label}“ markieren`, onAction: () => void run(() => api.updatePart(item.id, { status: next.status })) }]}
                  />
                )
              }
            >
              <ListText>{[item.brand, item.partNumber, `${item.quantity} Stück`].filter(Boolean).join(' · ')}</ListText>
            </ListRow>
          );
        })}
      </List>
    </>
  );
}
