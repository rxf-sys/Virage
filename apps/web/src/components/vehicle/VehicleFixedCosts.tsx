import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { describeTax, FIXED_COST_LABELS, hasEnded, INTERVAL_LABELS, isRunning, yearlyCents } from '../../lib/fixedCosts';
import { formatDate } from '../../lib/format';
import { isoToday } from '../../lib/maintenance';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import type { FixedCost, Vehicle } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, ListValue } from '../List';
import { FixedCostForm } from '../maintenance/FixedCostForm';
import { Metrics } from '../Metrics';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';

/** Service tab: insurance, tax and everything else that is paid regularly. */
export function VehicleFixedCosts({ vehicle }: { vehicle: Vehicle }) {
  const query = useQuery(queries.vehicleFixedCosts(vehicle.id));
  const { busy, error, run } = useAction();
  // The entry stays in place while its sheet fades out.
  const [edited, setEdited] = useState<FixedCost>();
  const [editing, setEditing] = useState(false);
  const today = isoToday();
  const costs = query.data ?? [];
  const running = costs.filter((c) => isRunning(c, today));
  const perYear = running.reduce((sum, c) => sum + yearlyCents(c), 0);
  const sorted = [...costs].sort((a, b) => Number(hasEnded(a, today)) - Number(hasEnded(b, today)));

  const period = ({ startsOn, endsOn }: FixedCost) => (endsOn ? `${formatDate(startsOn)} bis ${formatDate(endsOn)}` : `${startsOn > today ? 'ab' : 'seit'} ${formatDate(startsOn)}`);

  return (
    <Section
      title="Fixkosten"
      query={query}
      error={error}
      actions={
        <SheetButton label="Fixkosten eintragen">
          <FixedCostForm vehicle={vehicle} onSubmit={(input) => api.createFixedCost(vehicle.id, input)} />
        </SheetButton>
      }
    >
      <Sheet title="Fixkosten bearbeiten" isOpen={editing} onOpenChange={setEditing}>
        {edited && <FixedCostForm vehicle={vehicle} cost={edited} onSubmit={(input) => api.updateFixedCost(edited.id, input)} />}
      </Sheet>
      {query.data && costs.length === 0 && <EmptyNote icon="value">Noch keine Fixkosten, z. B. Versicherung, Kfz-Steuer oder Stellplatz.</EmptyNote>}
      {running.length > 0 && (
        <Metrics
          items={[
            { label: 'Pro Jahr', value: formatEuro(perYear) },
            { label: 'Pro Monat', value: formatEuro(perYear / 12) },
          ]}
        />
      )}
      {query.data && !running.some((c) => c.kind === 'tax') && <p className="muted">{describeTax(vehicle, today)}</p>}
      {costs.length > 0 && (
        <List label="Fixkosten" limit={6}>
          {sorted.map((c) => (
            <ListRow
              key={c.id}
              title={c.title}
              trailing={
                <>
                  <ListText>{hasEnded(c, today) ? 'beendet' : INTERVAL_LABELS[c.intervalMonths]}</ListText>
                  <ListValue>{formatEuro(c.amountCents)}</ListValue>
                </>
              }
              actions={
                <ActionMenu
                  label={`Aktionen für ${c.title}`}
                  disabled={busy}
                  items={[
                    {
                      label: 'Bearbeiten',
                      onAction: () => {
                        setEdited(c);
                        setEditing(true);
                      },
                    },
                    {
                      label: 'Löschen',
                      onAction: () => void run(() => api.deleteFixedCost(c.id)),
                      confirm: {
                        title: 'Fixkosten löschen?',
                        text: `„${c.title}“ wird endgültig gelöscht, auch aus den Kosten früherer Jahre. Läuft der Vertrag nur aus, trage stattdessen ein Ende ein.`,
                      },
                    },
                  ]}
                />
              }
            >
              <ListText>{[c.title !== FIXED_COST_LABELS[c.kind] && FIXED_COST_LABELS[c.kind], period(c)].filter(Boolean).join(' · ')}</ListText>
              {c.notes && <ListText>{c.notes}</ListText>}
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
