import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { Field } from '../Field';

interface VehicleVersionsProps {
  vehicleId: string;
  /** Called after a version was saved, so dependent views (change log) can refresh. */
  onChanged: () => void;
}

export function VehicleVersions({ vehicleId, onChanged }: VehicleVersionsProps) {
  const versions = useAsync(() => api.listVersions(vehicleId), [vehicleId]);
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
      versions.reload();
      onChanged();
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
      {versions.error && <ErrorNotice error={versions.error} onRetry={versions.reload} />}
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
        <ol className="version-list">
          {list.map((version, index) => {
            const previous = list[index + 1];
            return (
              <li key={version.id} className="version">
                <span className="version__number">V{version.number}</span>
                <div className="version__main">
                  <span className="version__label">{version.label}</span>
                  <span className="version__meta">
                    {formatDate(version.createdAt)} · {version.partCount} {version.partCount === 1 ? 'Teil' : 'Teile'} verbaut ·{' '}
                    {formatEuro(version.partsValueCents)}
                    {version.note && ` · ${version.note}`}
                  </span>
                </div>
                <div className="actions">
                  {previous && (
                    <Link
                      to={`/vehicles/${vehicleId}/compare?from=${previous.id}&to=${version.id}`}
                      className="btn btn--small"
                      aria-label={`V${version.number} mit V${previous.number} vergleichen`}
                    >
                      Was ist neu?
                    </Link>
                  )}
                  <Link
                    to={`/vehicles/${vehicleId}/compare?from=${version.id}`}
                    className="btn btn--small"
                    aria-label={`V${version.number} mit aktuellem Stand vergleichen`}
                  >
                    Mit heute
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
