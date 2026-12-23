import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { QueryError } from '../components/QueryError';
import { Field } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { vehicleTitle } from '../lib/format';
import { parseEuro } from '../lib/money';

export function ProjectFormPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const vehicles = useQuery(queries.vehicles());
  const [vehicleId, setVehicleId] = useState(params.get('vehicle') ?? '');
  const [title, setTitle] = useState('');
  const [budget, setBudget] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();

  const selectedVehicle = vehicleId || vehicles.data?.[0]?.id || '';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    const budgetCents = parseEuro(budget);
    if (!title.trim()) next.title = 'Bitte einen Titel angeben.';
    if (budgetCents === undefined) next.budget = 'Bitte einen Betrag wie 1.500,00 eingeben.';
    if (!selectedVehicle) next.vehicle = 'Bitte ein Fahrzeug wählen.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      const project = await api.createProject(selectedVehicle, {
        title: title.trim(),
        description: description.trim() || null,
        budgetCents: budgetCents ?? null,
      });
      navigate(`/projects/${project.id}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error : new Error(String(error)));
      setSaving(false);
    }
  }

  return (
    <div className="page page--narrow">
      <PageHeader back={{ to: '/projects', label: 'Projekte' }} title="Neues Projekt" description="Ein Umbau an einem Fahrzeug, z. B. „Stage 1“ oder „Fahrwerk“." />
      <QueryError query={vehicles} />
      {saveError && <ErrorNotice error={saveError} />}
      {vehicles.data && vehicles.data.length === 0 ? (
        <p className="muted">
          Lege zuerst ein <Link to="/vehicles/new">Fahrzeug</Link> an.
        </p>
      ) : (
        <form className="form card" onSubmit={submit} noValidate>
          <div className="form__section">
            <div className="field field--wide">
              <label className="field__label" htmlFor="project-vehicle">
                Fahrzeug *
              </label>
              <span className="select">
                <select id="project-vehicle" value={selectedVehicle} onChange={(e) => setVehicleId(e.target.value)}>
                  {vehicles.data?.map((v) => (
                    <option key={v.id} value={v.id}>
                      {vehicleTitle(v)}
                    </option>
                  ))}
                </select>
              </span>
              {errors.vehicle && <span className="field__error">{errors.vehicle}</span>}
            </div>
            <Field label="Titel *" value={title} onChange={setTitle} error={errors.title} className="field--wide" maxLength={120} />
            <Field label="Budget" value={budget} onChange={setBudget} error={errors.budget} hint="in Euro, optional" inputMode="decimal" />
            <Field label="Beschreibung" value={description} onChange={setDescription} multiline className="field--wide" />
          </div>
          <div className="form__actions">
            <Link to="/projects" className="btn">
              Abbrechen
            </Link>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              Projekt anlegen
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
