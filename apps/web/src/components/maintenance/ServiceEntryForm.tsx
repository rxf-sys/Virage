import { type FormEvent, useState } from 'react';
import { parseInteger, vehicleTitle } from '../../lib/format';
import { isoToday } from '../../lib/maintenance';
import { parseEuro } from '../../lib/money';
import {
  DOCUMENT_CATEGORY_LABELS,
  SERVICE_TYPES,
  SERVICE_TYPE_LABELS,
  type ServiceEntryInput,
  type ServiceType,
  type StoredFile,
  type Vehicle,
} from '../../lib/types';
import { Field } from '../Field';

interface ServiceEntryFormProps {
  /** Vehicles to choose from; omit when the vehicle is fixed. */
  vehicles?: Vehicle[];
  /** Documents that can be attached as invoice or report. */
  documents?: StoredFile[];
  busy: boolean;
  onSubmit: (vehicleId: string | undefined, input: ServiceEntryInput) => Promise<boolean>;
}

export function ServiceEntryForm({ vehicles, documents = [], busy, onSubmit }: ServiceEntryFormProps) {
  const [vehicleId, setVehicleId] = useState(vehicles?.[0]?.id ?? '');
  const [type, setType] = useState<ServiceType>('oil');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(isoToday());
  const [mileage, setMileage] = useState('');
  const [cost, setCost] = useState('');
  const [workshop, setWorkshop] = useState('');
  const [notes, setNotes] = useState('');
  const [fileId, setFileId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const costCents = parseEuro(cost);
    const mileageKm = parseInteger(mileage);
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (costCents === undefined) next.cost = 'Bitte einen Betrag wie 149,90 eingeben.';
    if (mileageKm === undefined) next.mileage = 'Bitte eine ganze Zahl eingeben.';
    if (vehicles && !vehicleId) next.vehicle = 'Bitte ein Fahrzeug wählen.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const ok = await onSubmit(vehicles ? vehicleId : undefined, {
      type,
      title: title.trim() || SERVICE_TYPE_LABELS[type],
      date,
      mileageKm: mileageKm ?? null,
      costCents: costCents ?? null,
      workshop: workshop.trim() || null,
      notes: notes.trim() || null,
      fileId: fileId || null,
    });
    if (ok) {
      setTitle('');
      setMileage('');
      setCost('');
      setWorkshop('');
      setNotes('');
      setFileId('');
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label="Wartung eintragen">
      <div className="inline-form__grid">
        {vehicles && (
          <div className="field">
            <label className="field__label" htmlFor="service-vehicle">
              Fahrzeug
            </label>
            <span className="select">
              <select id="service-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {vehicleTitle(v)}
                  </option>
                ))}
              </select>
            </span>
            {errors.vehicle && <span className="field__error">{errors.vehicle}</span>}
          </div>
        )}
        <div className="field">
          <label className="field__label" htmlFor="service-type">
            Art
          </label>
          <span className="select">
            <select id="service-type" value={type} onChange={(e) => setType(e.target.value as ServiceType)}>
              {SERVICE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SERVICE_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <Field label="Bezeichnung" value={title} onChange={setTitle} placeholder={SERVICE_TYPE_LABELS[type]} maxLength={120} />
        <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
        <Field label="Kilometerstand" value={mileage} onChange={setMileage} error={errors.mileage} inputMode="numeric" />
        <Field label="Kosten" value={cost} onChange={setCost} error={errors.cost} hint="in Euro" inputMode="decimal" />
        <Field label="Werkstatt" value={workshop} onChange={setWorkshop} maxLength={120} />
        {documents.length > 0 && (
          <div className="field">
            <label className="field__label" htmlFor="service-file">
              Beleg
            </label>
            <span className="select">
              <select id="service-file" value={fileId} onChange={(e) => setFileId(e.target.value)}>
                <option value="">Kein Beleg</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.originalName}
                    {d.category ? ` (${DOCUMENT_CATEGORY_LABELS[d.category]})` : ''}
                  </option>
                ))}
              </select>
            </span>
          </div>
        )}
        <Field label="Notiz" value={notes} onChange={setNotes} className="field--wide" />
      </div>
      <div className="inline-form__footer">
        <span className="muted">Passende Erinnerungen werden automatisch zurückgesetzt.</span>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Eintragen
        </button>
      </div>
    </form>
  );
}
