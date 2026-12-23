import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import type { PidDefinition } from '../../lib/obd/pids';
import { queries } from '../../lib/queries';
import type { Dashboard } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { DashboardForm } from './DashboardForm';

export function DashboardsSection({ definitions }: { definitions: PidDefinition[] }) {
  const dashboards = useQuery(queries.dashboards());
  const { busy, error, run } = useAction();
  const [edited, setEdited] = useState<Dashboard>();
  // The sheet keeps its content while it fades out.
  const [open, setOpen] = useState(false);
  const nameOf = (pid: string) => definitions.find((def) => def.pid === pid)?.name;

  return (
    <Section
      title="Dashboards"
      query={dashboards}
      error={error}
      actions={
        <SheetButton label="Dashboard anlegen">
          <DashboardForm definitions={definitions} onSubmit={api.createDashboard} />
        </SheetButton>
      }
    >
      {dashboards.data?.length === 0 && <EmptyNote icon="live">Noch kein Dashboard. Stelle dir die Anzeigen zusammen, die du beim Fahren brauchst.</EmptyNote>}
      {dashboards.data && dashboards.data.length > 0 && (
        <List label="Dashboards">
          {dashboards.data.map((dashboard) => (
            <ListRow
              key={dashboard.id}
              title={dashboard.name}
              actions={
                <ActionMenu
                  label={`Aktionen für das Dashboard ${dashboard.name}`}
                  disabled={busy}
                  items={[
                    {
                      label: 'Bearbeiten',
                      onAction: () => {
                        setEdited(dashboard);
                        setOpen(true);
                      },
                    },
                    {
                      label: 'Löschen',
                      onAction: () => void run(() => api.deleteDashboard(dashboard.id)),
                      confirm: { title: 'Dashboard löschen?', text: `„${dashboard.name}“ wird endgültig gelöscht.` },
                    },
                  ]}
                />
              }
            >
              <ListText>
                {dashboard.gauges
                  .map(({ pid }) => nameOf(pid))
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
            </ListRow>
          ))}
        </List>
      )}
      {edited && (
        <Sheet title={`${edited.name} bearbeiten`} isOpen={open} onOpenChange={setOpen}>
          <DashboardForm dashboard={edited} definitions={definitions} onSubmit={(input) => api.updateDashboard(edited.id, input)} />
        </Sheet>
      )}
    </Section>
  );
}
