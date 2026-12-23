import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import { useAction } from '../../lib/useAction';
import { ActionMenu } from '../ActionMenu';
import { Section } from '../Section';

export function CalendarSection() {
  const feed = useQuery(queries.calendar());
  const { busy, error, run } = useAction();
  const [copied, setCopied] = useState(false);
  const url = feed.data?.path ? location.origin + feed.data.path : undefined;

  return (
    <Section
      title="Kalender"
      query={feed}
      error={error}
      actions={
        url && (
          <ActionMenu
            label="Aktionen für den Kalender"
            disabled={busy}
            items={[
              {
                label: 'Neue Adresse',
                onAction: () => void run(api.createCalendar),
                confirm: {
                  title: 'Neue Adresse erstellen?',
                  text: 'Kalender mit der bisherigen Adresse bekommen keine Termine mehr. Du musst sie neu abonnieren.',
                  confirmLabel: 'Erstellen',
                },
              },
              {
                label: 'Ausschalten',
                onAction: () => void run(api.deleteCalendar),
                confirm: { title: 'Kalender ausschalten?', text: 'Abonnierte Kalender bekommen danach keine Termine mehr.', confirmLabel: 'Ausschalten' },
              },
            ]}
          />
        )
      }
    >
      <p className="muted">
        Ein Abo für deine Kalender-App mit allen Terminen, die ein Datum haben. Das Gerät mit dem Kalender muss den Server erreichen; Google Kalender und Outlook.com können das nur
        bei einer öffentlichen Adresse.
      </p>
      {feed.data && !url && (
        <div>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void run(api.createCalendar)}>
            Kalender einschalten
          </button>
        </div>
      )}
      {url && (
        <>
          <div className="field">
            <label className="field__label" htmlFor="calendar-url">
              Adresse
            </label>
            <input id="calendar-url" className="field__input" readOnly value={url} onFocus={(event) => event.target.select()} />
          </div>
          <div className="actions">
            <a className="btn btn--primary" href={url.replace(/^https?:/, 'webcal:')}>
              Abonnieren
            </a>
            {'clipboard' in navigator && (
              <button type="button" className="btn" onClick={() => void run(() => navigator.clipboard.writeText(url).then(() => setCopied(true)))}>
                {copied ? 'Kopiert' : 'Adresse kopieren'}
              </button>
            )}
          </div>
          <p className="muted">Wer die Adresse kennt, sieht die Termine ohne Anmeldung. Gib sie nicht weiter.</p>
        </>
      )}
    </Section>
  );
}
