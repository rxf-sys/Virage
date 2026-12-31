import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { Field } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { SelectField } from '../components/SelectField';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { kwToPs, vehicleTitle } from '../lib/format';
import { BODY_TYPE_LABELS, BODY_TYPES, FUEL_TYPE_LABELS, FUEL_TYPES, type Vehicle } from '../lib/types';
import { emptyForm, type FormErrors, type FormField, formFromVehicle, formToInput, type FormValues } from '../lib/vehicleForm';

const BODY_OPTIONS = [['', 'Keine Angabe'], ...BODY_TYPES.map((type) => [type, BODY_TYPE_LABELS[type]] as const)] as const;
const FUEL_OPTIONS = [['', 'Keine Angabe'], ...FUEL_TYPES.map((type) => [type, FUEL_TYPE_LABELS[type]] as const)] as const;

export function VehicleFormPage() {
  const { id } = useParams();
  const existing = useQuery({ ...queries.vehicle(id ?? ''), enabled: id !== undefined, refetchOnMount: 'always' });

  if (id === undefined) return <VehicleForm />;
  if (existing.error && !existing.data) return <ErrorNotice error={existing.error} onRetry={existing.refetch} />;
  // The form keeps the values it starts with, so it must not start from an outdated copy.
  if (!existing.data || !existing.isFetchedAfterMount) return <p className="muted">Lade Fahrzeug …</p>;
  return <VehicleForm key={existing.data.id} vehicle={existing.data} />;
}

function VehicleForm({ vehicle }: { vehicle?: Vehicle }) {
  const id = vehicle?.id;
  const isEdit = vehicle !== undefined;
  const navigate = useNavigate();
  const [values, setValues] = useState<FormValues>(() => (vehicle ? formFromVehicle(vehicle) : emptyForm()));
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<Error>();
  const [saving, setSaving] = useState(false);

  const bind = (field: FormField) => ({
    value: values[field],
    error: errors[field],
    onChange: (value: string) => setValues((v) => ({ ...v, [field]: value })),
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const { input, errors: nextErrors } = formToInput(values);
    setErrors(nextErrors);
    if (!input) return;
    setSaving(true);
    setSubmitError(undefined);
    try {
      const saved = id ? await api.updateVehicle(id, input) : await api.createVehicle(input);
      navigate(`/vehicles/${saved.id}`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error : new Error(String(error)));
      setSaving(false);
    }
  }

  const powerKw = Number(values.powerKw);
  const psHint = Number.isInteger(powerKw) && powerKw > 0 ? `entspricht ${kwToPs(powerKw)} PS` : 'Feld P.2 im Fahrzeugschein';
  const cancelTo = id ? `/vehicles/${id}` : '/';

  return (
    <div className="page page--narrow">
      <PageHeader
        back={vehicle ? { to: cancelTo, label: 'Fahrzeug' } : { to: cancelTo, label: 'Garage' }}
        title={vehicle ? 'Fahrzeug bearbeiten' : 'Fahrzeug anlegen'}
        description={vehicle && vehicleTitle(vehicle)}
      />
      <p className="muted">Pflichtfelder sind Marke und Modell. Alles andere kannst du später ergänzen.</p>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <fieldset className="form__section">
          <legend className="form__legend">Fahrzeug</legend>
          <Field label="Marke *" autoComplete="off" placeholder="z. B. Volkswagen" {...bind('make')} />
          <Field label="Modell *" autoComplete="off" placeholder="z. B. Golf VII" {...bind('model')} />
          <Field label="Variante" autoComplete="off" placeholder="z. B. GTI Performance" {...bind('variant')} />
          <Field label="Kennzeichen" autoComplete="off" {...bind('licensePlate')} />
        </fieldset>
        <fieldset className="form__section">
          <legend className="form__legend">Identifikation</legend>
          <Field label="FIN" autoComplete="off" maxLength={17} hint="17 Zeichen, Feld E im Fahrzeugschein" className="field--wide" {...bind('vin')} />
          <Field label="HSN" inputMode="numeric" maxLength={4} hint="Feld 2.1" {...bind('hsn')} />
          <Field label="TSN" autoComplete="off" maxLength={10} hint="Feld 2.2" {...bind('tsn')} />
          <Field label="Erstzulassung" type="date" {...bind('firstRegistration')} />
        </fieldset>
        <fieldset className="form__section">
          <legend className="form__legend">Technik</legend>
          <Field label="Motorkennbuchstaben" autoComplete="off" placeholder="z. B. CHHA" {...bind('engineCode')} />
          <Field label="Getriebe" autoComplete="off" placeholder="z. B. DSG 6-Gang" {...bind('gearbox')} />
          <Field label="Leistung (kW)" inputMode="numeric" hint={psHint} {...bind('powerKw')} />
          <Field label="Leergewicht (kg)" inputMode="numeric" {...bind('weightKg')} />
          <SelectField label="Karosserie" options={BODY_OPTIONS} hint="Bestimmt die Zeichnung in der Garage" {...bind('bodyType')} />
          <Field label="Länge (mm)" inputMode="numeric" hint="Feld 18, für den Maßstab in der Garage" {...bind('lengthMm')} />
          <SelectField label="Kraftstoff" options={FUEL_OPTIONS} hint="Feld P.3, Hybride wie ihr Verbrenner" {...bind('fuelType')} />
          <Field label="Hubraum (cm³)" inputMode="numeric" hint="Feld P.1" {...bind('displacementCcm')} />
          <Field label="CO₂ (g/km)" inputMode="numeric" hint="Feld V.7, für die Kfz-Steuer" {...bind('co2GPerKm')} />
          <Field label="Farbe" autoComplete="off" placeholder="z. B. Tornadorot" {...bind('colorName')} />
          <Field label="Farbcode" autoComplete="off" placeholder="z. B. LP3G" {...bind('colorCode')} />
        </fieldset>
        <fieldset className="form__section">
          <legend className="form__legend">Stand</legend>
          <Field label="Kilometerstand" inputMode="numeric" {...bind('mileageKm')} />
          <Field label="Notizen" multiline className="field--wide" {...bind('notes')} />
        </fieldset>
        {submitError && <ErrorNotice error={submitError} />}
        <div className="form__actions">
          <Link to={cancelTo} className="btn">
            Abbrechen
          </Link>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Speichere …' : isEdit ? 'Änderungen speichern' : 'Fahrzeug anlegen'}
          </button>
        </div>
      </form>
    </div>
  );
}
