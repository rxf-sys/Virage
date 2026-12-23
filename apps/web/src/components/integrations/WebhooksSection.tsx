import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { queries } from '../../lib/queries';
import { type Webhook, WEBHOOK_EVENTS, type WebhookCreate, type WebhookEvent } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { Field } from '../Field';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { SheetButton, SheetForm } from '../Sheet';
import { StatusPill } from '../StatusPill';

const EVENT_LABELS: Record<WebhookEvent, string> = { change: 'Änderungen', due: 'Fälligkeiten' };

const stateOf = ({ lastSentAt, lastError }: Webhook) =>
  lastSentAt && (lastError ? <StatusPill status="due-overdue" label="Fehlgeschlagen" /> : <StatusPill status="due-ok" label="Zugestellt" />);

export function WebhooksSection() {
  const webhooks = useQuery(queries.webhooks());
  const { busy, error, run } = useAction();

  async function test(id: string) {
    await run(() => api.testWebhook(id));
    // A failed one is noted at the webhook as well.
    await webhooks.refetch();
  }

  return (
    <Section
      title="Webhooks"
      query={webhooks}
      error={error}
      actions={
        <SheetButton label="Webhook anlegen">
          <WebhookForm onSubmit={api.createWebhook} />
        </SheetButton>
      }
    >
      <p className="muted">Virage schickt Ereignisse als JSON an eine Adresse in deinem Netz, zum Beispiel an einen Webhook-Auslöser von Home Assistant. Was nicht ankommt, wird nicht wiederholt.</p>
      {webhooks.data && webhooks.data.length > 0 && (
        <List label="Webhooks">
          {webhooks.data.map((hook) => (
            <ListRow
              key={hook.id}
              title={hook.name}
              trailing={stateOf(hook)}
              actions={
                <ActionMenu
                  label={`Aktionen für den Webhook ${hook.name}`}
                  disabled={busy}
                  items={[
                    { label: 'Test senden', onAction: () => void test(hook.id) },
                    {
                      label: 'Löschen',
                      onAction: () => void run(() => api.deleteWebhook(hook.id)),
                      confirm: { title: 'Webhook löschen?', text: `„${hook.name}“ bekommt danach keine Ereignisse mehr.` },
                    },
                  ]}
                />
              }
            >
              <ListText>
                {[hook.events.map((event) => EVENT_LABELS[event]).join(' und '), new URL(hook.url).host, hook.lastSentAt && `zuletzt am ${formatDate(hook.lastSentAt)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
              {hook.lastError && <ListText>{hook.lastError}</ListText>}
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}

function WebhookForm({ onSubmit }: { onSubmit: (input: WebhookCreate) => Promise<unknown> }) {
  const [name, setName] = useState('Home Assistant');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<WebhookEvent[]>(['due']);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const address = url.trim();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) next.url = 'Bitte eine Adresse mit http:// oder https:// eingeben.';
    if (events.length === 0) next.events = 'Bitte mindestens ein Ereignis wählen.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () => onSubmit({ name: name.trim(), url: address, events });
  }

  return (
    <SheetForm submitLabel="Anlegen" onSubmit={submit}>
      <Field label="Name" value={name} onChange={setName} error={errors.name} maxLength={60} className="field--wide" />
      <Field label="Adresse" value={url} onChange={setUrl} error={errors.url} type="url" placeholder="http://homeassistant.local:8123/api/webhook/…" className="field--wide" />
      {WEBHOOK_EVENTS.map((event) => (
        <label key={event} className="checkbox field--wide">
          <input type="checkbox" checked={events.includes(event)} onChange={(e) => setEvents(e.target.checked ? [...events, event] : events.filter((other) => other !== event))} />
          {EVENT_LABELS[event]}
        </label>
      ))}
      {errors.events && <span className="field__error field--wide">{errors.events}</span>}
    </SheetForm>
  );
}
