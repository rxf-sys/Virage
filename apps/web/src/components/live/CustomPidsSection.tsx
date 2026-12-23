import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import type { CustomPid } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { CustomPidForm } from './CustomPidForm';

export function CustomPidsSection() {
  const pids = useQuery(queries.customPids());
  const { busy, error, run } = useAction();
  const [edited, setEdited] = useState<CustomPid>();
  // The sheet keeps its content while it fades out.
  const [open, setOpen] = useState(false);

  return (
    <Section
      title="Eigene Messwerte"
      query={pids}
      error={error}
      actions={
        <SheetButton label="Messwert anlegen">
          <CustomPidForm onSubmit={api.createCustomPid} />
        </SheetButton>
      }
    >
      <p className="muted">Werte, die OBD-II nicht kennt, zum Beispiel aus dem Datenblatt einer Software oder aus einem Forum zu deinem Motor.</p>
      {pids.data && pids.data.length > 0 && (
        <List label="Eigene Messwerte">
          {pids.data.map((pid) => (
            <ListRow
              key={pid.id}
              title={pid.name}
              actions={
                <ActionMenu
                  label={`Aktionen für den Messwert ${pid.name}`}
                  disabled={busy}
                  items={[
                    {
                      label: 'Bearbeiten',
                      onAction: () => {
                        setEdited(pid);
                        setOpen(true);
                      },
                    },
                    {
                      label: 'Löschen',
                      onAction: () => void run(() => api.deleteCustomPid(pid.id)),
                      confirm: { title: 'Messwert löschen?', text: `„${pid.name}“ verschwindet auch aus deinen Dashboards. Aufnahmen bleiben erhalten.` },
                    },
                  ]}
                />
              }
            >
              <ListText>{[pid.header ? `${pid.request} an ${pid.header}` : pid.request, [pid.formula, pid.unit].filter(Boolean).join(' ')].join(' · ')}</ListText>
            </ListRow>
          ))}
        </List>
      )}
      {edited && (
        <Sheet title={`${edited.name} bearbeiten`} isOpen={open} onOpenChange={setOpen}>
          <CustomPidForm pid={edited} onSubmit={(input) => api.updateCustomPid(edited.id, input)} />
        </Sheet>
      )}
    </Section>
  );
}
