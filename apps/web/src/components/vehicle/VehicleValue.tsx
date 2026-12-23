import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { formatEstimateDelta, formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import type { VehicleValue as Value } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText, ListValue } from '../List';
import { type Metric, Metrics } from '../Metrics';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { EstimateForm } from './EstimateForm';
import { PurchaseForm } from './PurchaseForm';

function valueMetrics({ invested, estimates }: Value): Metric[] {
  const latest = estimates.at(-1);
  const metrics: Metric[] = [
    {
      label: 'Investiert',
      value: formatEuro(invested.totalCents),
      note: `Kauf ${formatEuro(invested.purchaseCents)} · Teile ${formatEuro(invested.partsCents)} · Service ${formatEuro(invested.serviceCents)}`,
    },
  ];
  if (latest) {
    const difference = latest.valueCents - invested.totalCents;
    metrics.push(
      { label: 'Aktueller Schätzwert', value: formatEuro(latest.valueCents), note: `vom ${formatDate(latest.date)}` },
      {
        label: 'Differenz',
        value: formatEstimateDelta(difference),
        note: difference < 0 ? 'Wert unter der investierten Summe' : 'Wert über der investierten Summe',
      },
    );
  }
  return metrics;
}

/** Build tab: what went into the car (purchase, parts, service) against the estimated market value. */
export function VehicleValue({ vehicleId }: { vehicleId: string }) {
  const value = useQuery(queries.vehicleValue(vehicleId));
  const { busy, error, run } = useAction();
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const data = value.data;

  return (
    <Section
      title="Wertentwicklung"
      query={value}
      error={error}
      actions={
        <>
          <SheetButton label="Schätzwert eintragen">
            <EstimateForm onSubmit={(input) => api.createValueEstimate(vehicleId, input)} />
          </SheetButton>
          <ActionMenu label="Weitere Aktionen zur Wertentwicklung" items={[{ label: 'Kaufpreis bearbeiten', onAction: () => setPurchaseOpen(true) }]} />
        </>
      }
    >
      {data && (
        <>
          <Sheet title="Kaufpreis bearbeiten" isOpen={purchaseOpen} onOpenChange={setPurchaseOpen}>
            <PurchaseForm
              priceCents={data.purchasePriceCents}
              date={data.purchaseDate}
              onSubmit={(priceCents, date) => api.setPurchase(vehicleId, priceCents, date)}
            />
          </Sheet>
          <Metrics items={valueMetrics(data)} />
          <p className="muted">
            {data.purchasePriceCents !== null
              ? `Kaufpreis ${formatEuro(data.purchasePriceCents)}${data.purchaseDate ? ` am ${formatDate(data.purchaseDate)}` : ''}`
              : 'Kein Kaufpreis hinterlegt.'}
          </p>
          {data.estimates.length > 0 && (
            <List label="Schätzwerte" ordered limit={5}>
              {[...data.estimates].reverse().map((e) => (
                <ListRow
                  key={e.id}
                  title={formatEuro(e.valueCents)}
                  trailing={<ListValue>{formatEstimateDelta(e.valueCents - e.investedCents)}</ListValue>}
                  actions={
                    <ActionMenu
                      label={`Aktionen für die Schätzung vom ${formatDate(e.date)}`}
                      disabled={busy}
                      items={[
                        {
                          label: 'Löschen',
                          onAction: () => void run(() => api.deleteValueEstimate(e.id)),
                          confirm: { title: 'Schätzung löschen?', text: `Die Schätzung vom ${formatDate(e.date)} über ${formatEuro(e.valueCents)} wird endgültig gelöscht.` },
                        },
                      ]}
                    />
                  }
                >
                  <ListText>
                    {[formatDate(e.date), e.source, `bis dahin ${formatEuro(e.investedCents)} investiert`].filter(Boolean).join(' · ')}
                  </ListText>
                </ListRow>
              ))}
            </List>
          )}
        </>
      )}
    </Section>
  );
}
