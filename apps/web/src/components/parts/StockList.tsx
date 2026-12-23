import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { vehicleTitle } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import { formatAmount, isLow, UNIT_SIGNS } from '../../lib/stock';
import type { StockItem } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ListValue } from '../List';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { StatusPill } from '../StatusPill';
import { StockItemForm } from './StockItemForm';
import { StockMoveForm } from './StockMoveForm';

const SHEET_TITLES = { take: 'entnehmen', add: 'auffüllen', edit: 'bearbeiten' };

/** Oil, filters and whatever else is kept in the garage. */
export function StockList() {
  const stock = useQuery(queries.stock());
  const vehicles = useQuery(queries.vehicles());
  const { busy, error, run } = useAction();
  const [sheet, setSheet] = useState<{ kind: keyof typeof SHEET_TITLES; item: StockItem }>();
  // The sheet keeps its content while it fades out.
  const [open, setOpen] = useState(false);
  const show = (kind: keyof typeof SHEET_TITLES, item: StockItem) => {
    setSheet({ kind, item });
    setOpen(true);
  };

  return (
    <Section
      title="Lager"
      query={stock}
      error={error}
      actions={
        <SheetButton label="Artikel hinzufügen">
          <StockItemForm vehicles={vehicles.data ?? []} onSubmit={api.createStock} />
        </SheetButton>
      }
    >
      {stock.data?.length === 0 && <EmptyNote icon="stock">Noch nichts im Lager. Hier stehen Öl, Filter und anderes Verbrauchsmaterial.</EmptyNote>}
      {stock.data && stock.data.length > 0 && (
        <List label="Lager">
          {stock.data.map((item) => {
            const vehicle = vehicles.data?.find((v) => v.id === item.vehicleId);
            return (
              <ListRow
                key={item.id}
                title={[item.brand, item.name].filter(Boolean).join(' ')}
                trailing={
                  <>
                    {isLow(item) && <StatusPill status="due-soon" label="Knapp" />}
                    <ListValue>{formatAmount(item.amountMilli, item.unit)}</ListValue>
                  </>
                }
                actions={
                  <ActionMenu
                    label={`Aktionen für ${item.name}`}
                    disabled={busy}
                    items={[
                      ...(item.amountMilli > 0 ? [{ label: 'Entnehmen', onAction: () => show('take', item) }] : []),
                      { label: 'Auffüllen', onAction: () => show('add', item) },
                      { label: 'Bearbeiten', onAction: () => show('edit', item) },
                      {
                        label: 'Löschen',
                        onAction: () => void run(() => api.deleteStock(item.id)),
                        confirm: { title: 'Artikel löschen?', text: `„${item.name}“ wird endgültig aus dem Lager gelöscht.` },
                      },
                    ]}
                  />
                }
              >
                <ListText>
                  {[item.partNumber, item.place, vehicle && vehicleTitle(vehicle), item.priceCents !== null && `${formatEuro(item.priceCents)}/${UNIT_SIGNS[item.unit]}`]
                    .filter(Boolean)
                    .join(' · ')}
                </ListText>
              </ListRow>
            );
          })}
        </List>
      )}
      {sheet && (
        <Sheet title={`${sheet.item.name} ${SHEET_TITLES[sheet.kind]}`} isOpen={open} onOpenChange={setOpen}>
          {sheet.kind === 'edit' ? (
            <StockItemForm item={sheet.item} vehicles={vehicles.data ?? []} onSubmit={(input) => api.updateStock(sheet.item.id, input)} />
          ) : (
            <StockMoveForm item={sheet.item} take={sheet.kind === 'take'} onSubmit={(changeMilli) => api.moveStock(sheet.item.id, { changeMilli })} />
          )}
        </Sheet>
      )}
    </Section>
  );
}
