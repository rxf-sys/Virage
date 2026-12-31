import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useAuth } from '../app/auth';
import { ActionMenu } from '../components/ActionMenu';
import { ErrorNotice } from '../components/ErrorNotice';
import { Field } from '../components/Field';
import { List, ListRow, ListText } from '../components/List';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { formatDate } from '../lib/format';
import { deviceName } from '../lib/deviceName';
import { createPasskey, describeAuthError } from '../lib/passkey';
import type { Passkey } from '../lib/types';
import { useCompactLayout } from '../lib/useMediaQuery';

export function AccessPage() {
  const { requireLogin } = useAuth();
  const compact = useCompactLayout();
  const { data: passkeys, error: loadError, refetch } = useQuery(queries.passkeys());
  const [name, setName] = useState(() => deviceName(navigator.userAgent));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      setError(describeAuthError(cause, 'Deine Anmeldung ist abgelaufen.'));
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent) {
    event.preventDefault();
    void run(() => createPasskey(name));
  }

  const describe = (passkey: Passkey) =>
    `Eingerichtet am ${formatDate(passkey.createdAt)} · ${passkey.lastUsedAt ? `zuletzt benutzt am ${formatDate(passkey.lastUsedAt)}` : 'noch nicht benutzt'}`;

  return (
    <div className="page page--narrow">
      <PageHeader
        back={compact ? { to: '/settings', label: 'Einstellungen' } : undefined}
        title="Zugang"
        description="Geräte, die sich mit einem Passkey anmelden können."
        actions={
          <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => {
            await api.logout();
            requireLogin();
          })}>
            Abmelden
          </button>
        }
      />
      {loadError && <ErrorNotice error={loadError} onRetry={refetch} />}
      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}
      <section className="section">
        <h2>Passkeys</h2>
        {passkeys && passkeys.length < 2 && (
          <p className="muted">
            {passkeys.length === 0 ? 'Noch kein Passkey eingerichtet.' : 'Richte noch ein zweites Gerät ein.'} So kommst du auch dann hinein, wenn eines verloren geht.
          </p>
        )}
        {passkeys && passkeys.length > 0 && (
          <List>
            {passkeys.map((passkey) => (
              <ListRow
                key={passkey.id}
                title={passkey.name}
                trailing={passkey.current && <StatusPill status="ok" label="Aktuelle Anmeldung" />}
                actions={
                  !passkey.current &&
                  passkeys.length > 1 && (
                    <ActionMenu
                      label={`Aktionen für den Passkey ${passkey.name}`}
                      disabled={busy}
                      items={[
                        {
                          label: 'Entfernen',
                          onAction: () => void run(() => api.deletePasskey(passkey.id)),
                          confirm: {
                            title: 'Passkey entfernen?',
                            text: `Mit „${passkey.name}“ ist danach keine Anmeldung mehr möglich. Geräte, die sich damit angemeldet haben, werden abgemeldet.`,
                            confirmLabel: 'Entfernen',
                          },
                        },
                      ]}
                    />
                  )
                }
              >
                <ListText>{describe(passkey)}</ListText>
              </ListRow>
            ))}
          </List>
        )}
        <form className="access__add" onSubmit={add}>
          <Field label="Name des Geräts" value={name} onChange={setName} maxLength={60} required />
          <button type="submit" className="btn btn--primary" disabled={busy}>
            Passkey einrichten
          </button>
        </form>
        <p className="muted">Entfernst du einen Passkey, werden die Geräte abgemeldet, die sich damit angemeldet haben.</p>
      </section>
    </div>
  );
}
