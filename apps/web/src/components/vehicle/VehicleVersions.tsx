import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import { formatDate } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { ErrorNotice } from '../ErrorNotice';
import { List, ListRow, ListText } from '../List';
import { Field } from '../Field';

export function VehicleVersions({ vehicleId }: { vehicleId: string }) {
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [labelError, setLabelError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!label.trim()) {
      setLabelError('Bitte eine Bezeichnung angeben.');
      return;
    }
    setLabelError(undefined);
    setSaving(true);
    setSaveError(undefined);
    try {
      await api.createVersion(vehicleId, { label: label.trim(), note: note.trim() || null });
      setLabel('');
      setNote('');
      setOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setSaving(false);
    }
  }

  const list = versions.data ?? [];

  return (
    <section className="card section" aria-labelledby="versions-heading">
      <div className="section__header">
        <h2 id="versions-heading">Versionen</h2>
        <div className="actions">
          {list.length > 0 && (
            <Link to={`/vehicles/${vehicleId}/compare`} className="btn btn--small">
              Vergleichen
            </Link>
          )}
          <button type="button" className="btn btn--small" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            Stand speichern
          </button>
        </div>
      </div>
      {versions.error && <ErrorNotice error={versions.error} onRetry={versions.refetch} />}
      {saveError && <ErrorNotice error={saveError} />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.form
            className="version-form"
            onSubmit={submit}
            noValidate
            aria-label="Stand speichern"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <Field label="Bezeichnung *" value={label} onChange={setLabel} error={labelError} maxLength={120} hint="z. B. „Serie“ oder „Winter 2026“" />
            <Field label="Notiz" value={note} onChange={setNote} />
            <button type="submit" className="btn btn--primary" disabled={saving}>
              Speichern
            </button>
          </motion.form>
        )}
      </AnimatePresence>
      {versions.data && list.length === 0 && (
        <p className="muted">
          Noch keine Versionen. Speichere den aktuellen Stand, z. B. als „Serie“, bevor du umbaust. Abgeschlossene Projekte erzeugen
          automatisch eine Version.
        </p>
      )}
      {list.length > 0 && (
        <List ordered>
          {list.map((version, index) => {
            const previous = list[index + 1];
            return (
              <ListRow
                key={version.id}
                leading={<span className="version__number">V{version.number}</span>}
                title={version.label}
                wrapActions
                actions={
                  <>
                    {previous && (
                      <Link
                        to={`/vehicles/${vehicleId}/compare?from=${previous.id}&to=${version.id}`}
                        className="btn btn--small"
                        aria-label={`Was ist neu? V${version.number} gegenüber V${previous.number}`}
                      >
                        Was ist neu?
                      </Link>
                    )}
                    <Link
                      to={`/vehicles/${vehicleId}/compare?from=${version.id}`}
                      className="btn btn--small"
                      aria-label={`V${version.number} mit heute vergleichen`}
                    >
                      Mit heute
                    </Link>
                  </>
                }
              >
                <ListText>
                  {formatDate(version.createdAt)} · {version.partCount} {version.partCount === 1 ? 'Teil' : 'Teile'} verbaut ·{' '}
                  {formatEuro(version.partsValueCents)}
                  {version.note && ` · ${version.note}`}
                </ListText>
              </ListRow>
            );
          })}
        </List>
      )}
    </section>
  );
}
