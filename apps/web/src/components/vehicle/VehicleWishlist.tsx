import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import { PART_CATEGORY_LABELS, WISH_PRIORITY_LABELS, type WishItem, type Wishlist, type WishPriority } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { type ActionItem, ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ListValue } from '../List';
import { type Metric, Metrics } from '../Metrics';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { StatusPill } from '../StatusPill';
import { WishBudgetForm } from './WishBudgetForm';
import { WishForm } from './WishForm';

const PRIORITY_PILL: Record<WishPriority, string> = { high: 'due-overdue', medium: 'due-soon', low: 'due-ok' };

function wishlistMetrics({ totalCents, unpricedCount, budgetCents }: Wishlist): Metric[] {
  const metrics: Metric[] = [{ label: 'Summe', value: formatEuro(totalCents), note: unpricedCount > 0 && `+ ${unpricedCount} ohne Preis` }];
  if (budgetCents !== null) {
    const rest = budgetCents - totalCents;
    metrics.push({
      label: 'Budget',
      value: formatEuro(budgetCents),
      note: rest < 0 ? <span className="metric__over">{formatEuro(-rest)} drüber</span> : `${formatEuro(rest)} übrig`,
    });
  }
  return metrics;
}

/** Build tab: parts the owner wants, with dealer links, priority and a budget. */
export function VehicleWishlist({ vehicleId }: { vehicleId: string }) {
  const wishlist = useQuery(queries.vehicleWishlist(vehicleId));
  const projects = useQuery(queries.vehicleProjects(vehicleId));
  const { busy, error, run } = useAction();
  const [budgetOpen, setBudgetOpen] = useState(false);

  const data = wishlist.data;
  const openProjects = projects.data?.filter((p) => p.status !== 'done') ?? [];

  const actionsFor = (item: WishItem): ActionItem[] => [
    ...openProjects.map((project) => ({
      label: `In „${project.title}“ übernehmen`,
      onAction: () => void run(() => api.moveWish(item.id, project.id)),
    })),
    {
      label: 'Entfernen',
      onAction: () => void run(() => api.deleteWish(item.id)),
      confirm: { title: 'Wunsch entfernen?', text: `„${item.name}“ wird endgültig von der Wunschliste gelöscht.`, confirmLabel: 'Entfernen' },
    },
  ];

  return (
    <Section
      title="Wunschliste"
      query={wishlist}
      error={error}
      actions={
        <>
          <SheetButton label="Wunsch hinzufügen">
            <WishForm onSubmit={(input) => api.createWish(vehicleId, input)} />
          </SheetButton>
          <ActionMenu label="Weitere Aktionen zur Wunschliste" items={[{ label: 'Budget festlegen', onAction: () => setBudgetOpen(true) }]} />
        </>
      }
    >
      <Sheet title="Budget festlegen" isOpen={budgetOpen} onOpenChange={setBudgetOpen}>
        <WishBudgetForm budgetCents={data?.budgetCents ?? null} onSubmit={(cents) => api.setWishlistBudget(vehicleId, cents)} />
      </Sheet>
      {data?.items.length === 0 && <EmptyNote icon="wish">Noch nichts auf der Wunschliste.</EmptyNote>}
      {data && (data.items.length > 0 || data.budgetCents !== null) && <Metrics items={wishlistMetrics(data)} />}
      {data && data.items.length > 0 && (
        <List limit={6}>
          {data.items.map((item) => (
            <ListRow
              key={item.id}
              title={item.name}
              trailing={
                <>
                  <StatusPill status={PRIORITY_PILL[item.priority]} label={WISH_PRIORITY_LABELS[item.priority]} />
                  <ListValue>{item.priceCents !== null ? formatEuro(item.priceCents * item.quantity) : '–'}</ListValue>
                </>
              }
              actions={<ActionMenu label={`Aktionen für ${item.name}`} disabled={busy} items={actionsFor(item)} />}
            >
              <ListText>
                {[item.brand, PART_CATEGORY_LABELS[item.category], item.quantity > 1 && item.priceCents !== null && `${item.quantity} × ${formatEuro(item.priceCents)}`]
                  .filter(Boolean)
                  .join(' · ')}
                {item.url && (
                  <>
                    {' · '}
                    <a href={item.url} target="_blank" rel="noreferrer noopener">
                      Zum Händler
                    </a>
                  </>
                )}
              </ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
