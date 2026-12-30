import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { formatDate, formatNumber, vehicleTitle } from '../../lib/format';
import { formatLitres } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import { discardEntry, flushOutbox, type OutboxEntry, useOutbox } from '../../lib/outbox';
import { queries } from '../../lib/queries';
import { snapshotTime } from '../../lib/snapshot';
import type { Vehicle } from '../../lib/types';
import type { ServerStatus } from '../../lib/useServerHealth';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { StatusText } from '../StatusPill';

const TITLES: Record<OutboxEntry['kind'], string> = { fuel: 'Tankfüllung', service: 'Wartung', mileage: 'Kilometerstand' };

function describeEntry(entry: OutboxEntry): string {
  switch (entry.kind) {
    case 'fuel':
      return [formatDate(entry.input.date), formatLitres(entry.input.volumeMl), formatEuro(entry.input.totalCents)].join(' · ');
    case 'service':
      return [formatDate(entry.input.date), entry.input.title].join(' · ');
    case 'mileage':
      return `${formatNumber(entry.input.mileageKm)} km`;
  }
}

const timeFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Above every page while the server is missing or entries wait for it. */
export function ConnectionState({ status }: { status: ServerStatus }) {
  const queryClient = useQueryClient();
  const entries = useOutbox();
  // Loaded on every page, so that entries can be made for each vehicle without a connection.
  const vehicles = useQuery(queries.vehicles());
  const waiting = entries.length > 0;

  // What changed in the meantime, on other devices too.
  useEffect(() => {
    if (status === 'offline') return () => void queryClient.invalidateQueries();
  }, [status, queryClient]);

  useEffect(() => {
    if (status === 'online' && waiting) void flushOutbox();
  }, [status, waiting]);

  if (status !== 'offline' && !waiting) return null;
  return (
    <div className="content__column connection">
      {status === 'offline' && <OfflineNotice />}
      {waiting && <PendingEntries entries={entries} vehicles={vehicles.data ?? []} />}
    </div>
  );
}

function OfflineNotice() {
  const time = snapshotTime();
  return (
    <p className="notice notice--offline" role="status">
      {time === undefined ? 'Keine Verbindung zum Server.' : `Keine Verbindung zum Server. Du siehst den Stand vom ${timeFormat.format(time)}.`}
    </p>
  );
}

function PendingEntries({ entries, vehicles }: { entries: OutboxEntry[]; vehicles: Vehicle[] }) {
  return (
    <Section title="Noch nicht übertragen">
      <p className="muted">Wird übertragen, sobald die App offen ist und den Server erreicht.</p>
      <List label="Noch nicht übertragen">
        {entries.map((entry) => {
          const vehicle = vehicles.find((v) => v.id === entry.vehicleId);
          return (
            <ListRow
              key={entry.id}
              title={[TITLES[entry.kind], vehicle && vehicleTitle(vehicle)].filter(Boolean).join(' · ')}
              actions={
                <ActionMenu
                  label={`Aktionen für ${TITLES[entry.kind]}`}
                  items={[
                    {
                      label: 'Verwerfen',
                      onAction: () => discardEntry(entry.id),
                      confirm: { title: 'Eintrag verwerfen?', text: 'Er liegt nur auf diesem Gerät und ist danach weg.', confirmLabel: 'Verwerfen' },
                    },
                  ]}
                />
              }
            >
              <ListText>{describeEntry(entry)}</ListText>
              {entry.error && (
                <ListText>
                  <StatusText status="alert" label={`Vom Server abgelehnt: ${entry.error}`} />
                </ListText>
              )}
            </ListRow>
          );
        })}
      </List>
    </Section>
  );
}
