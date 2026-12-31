import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { enablePush, removePush } from '../../lib/push';
import type { PushSupport } from '../../lib/pushState';
import { queries } from '../../lib/queries';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { StatusPill } from '../StatusPill';

const HINTS: Record<Exclude<PushSupport, 'ready'>, string> = {
  needsInstall: 'Auf iPhone und iPad gehen Mitteilungen nur in der installierten App: in Safari auf Teilen tippen, „Zum Home-Bildschirm“ wählen und Virage von dort öffnen.',
  insecure: 'Mitteilungen brauchen eine Adresse mit https. Öffne Virage über die Adresse aus APP_ORIGIN.',
  unsupported: 'Dieser Browser kann keine Mitteilungen empfangen.',
  blocked: 'Mitteilungen sind für Virage gesperrt. Erlaube sie in den Einstellungen des Geräts oder Browsers.',
};

export function PushSection() {
  const status = useQuery(queries.push());
  const own = useQuery(queries.ownPush());
  const { busy, error, run } = useAction();
  const devices = status.data?.devices ?? [];
  const isOwnActive = devices.some(({ endpoint }) => endpoint === own.data?.endpoint);

  const change = (action: () => Promise<unknown>) =>
    run(async () => {
      await action();
      await own.refetch();
    });

  return (
    <Section title="Mitteilungen" query={status} error={error}>
      <p className="muted">Virage meldet sich 30 Tage und eine Woche vor einem Termin und wenn er überfällig ist, zwischen 9 und 21 Uhr.</p>
      {own.data && own.data.support !== 'ready' && <p className="muted">{HINTS[own.data.support]}</p>}
      {status.data && own.data?.support === 'ready' && !isOwnActive && (
        <div>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void change(() => enablePush(status.data))}>
            Auf diesem Gerät einschalten
          </button>
        </div>
      )}
      {devices.length > 0 && (
        <List label="Geräte mit Mitteilungen">
          {devices.map((device) => (
            <ListRow
              key={device.id}
              title={device.name}
              trailing={device.endpoint === own.data?.endpoint && <StatusPill status="ok" label="Dieses Gerät" />}
              actions={
                <ActionMenu
                  label={`Aktionen für das Gerät ${device.name}`}
                  disabled={busy}
                  items={[
                    { label: 'Test senden', onAction: () => void run(() => api.testPushDevice(device.id)) },
                    { label: 'Ausschalten', onAction: () => void change(() => removePush(device)) },
                  ]}
                />
              }
            >
              <ListText>Eingeschaltet am {formatDate(device.createdAt)}</ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
