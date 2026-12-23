import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { queries } from '../../lib/queries';
import type { CreatedAccessKey } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { CopyField } from '../CopyField';
import { Field } from '../Field';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { SheetButton, SheetForm } from '../Sheet';

export function AccessKeysSection() {
  const keys = useQuery(queries.accessKeys());
  const { busy, error, run } = useAction();
  const [created, setCreated] = useState<CreatedAccessKey>();

  return (
    <Section
      title="Home Assistant"
      query={keys}
      error={error}
      actions={
        <SheetButton label="Schlüssel anlegen">
          <AccessKeyForm onSubmit={async (name) => setCreated(await api.createAccessKey({ name }))} />
        </SheetButton>
      }
    >
      <p className="muted">
        Kilometerstand, Verbrauch, Kosten und Fälligkeiten als Sensoren. Ein Zugangsschlüssel darf nur diese Werte lesen. Ein Beispiel für die Einrichtung steht in der README.
      </p>
      <CopyField label="Adresse" value={`${location.origin}/api/integrations/state`} />
      {created && (
        <div className="notice notice--new" role="status">
          <span>Der Schlüssel „{created.name}“ wird nur jetzt angezeigt.</span>
          <CopyField label="Schlüssel" value={created.secret} />
        </div>
      )}
      {keys.data && keys.data.length > 0 && (
        <List label="Zugangsschlüssel">
          {keys.data.map((key) => (
            <ListRow
              key={key.id}
              title={key.name}
              actions={
                <ActionMenu
                  label={`Aktionen für den Schlüssel ${key.name}`}
                  disabled={busy}
                  items={[
                    {
                      label: 'Löschen',
                      onAction: () =>
                        void run(async () => {
                          await api.deleteAccessKey(key.id);
                          if (created?.id === key.id) setCreated(undefined);
                        }),
                      confirm: { title: 'Schlüssel löschen?', text: 'Systeme mit diesem Schlüssel bekommen danach keine Werte mehr.' },
                    },
                  ]}
                />
              }
            >
              <ListText>{[`Angelegt am ${formatDate(key.createdAt)}`, key.lastUsedAt ? `zuletzt benutzt am ${formatDate(key.lastUsedAt)}` : 'noch nicht benutzt'].join(' · ')}</ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}

function AccessKeyForm({ onSubmit }: { onSubmit: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('Home Assistant');
  const [error, setError] = useState<string>();

  function submit() {
    const trimmed = name.trim();
    setError(trimmed ? undefined : 'Bitte einen Namen eingeben.');
    return trimmed ? () => onSubmit(trimmed) : undefined;
  }

  return (
    <SheetForm submitLabel="Anlegen" onSubmit={submit}>
      <Field label="Name" value={name} onChange={setName} error={error} maxLength={60} className="field--wide" />
    </SheetForm>
  );
}
