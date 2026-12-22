import { useState } from 'react';
import { parseInteger, vehicleTitle } from '../../lib/format';
import { isoToday } from '../../lib/maintenance';
import { parseEuro } from '../../lib/money';
import {
  DOCUMENT_CATEGORY_LABELS,
  SERVICE_TYPES,
  SERVICE_TYPE_LABELS,
  type ServiceCreate,
  type ServiceType,
  type StoredFile,
  type Vehicle,
} from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface ServiceEntryFormProps {
  /** Vehicles to choose from; without them the entry belongs to the vehicle of the page. */
  vehicles?: Vehicle[];
  /** Documents that can be attached as invoice or report. */
  documents?: StoredFile[];
  /** `vehicleId` is empty without `vehicles`. */
  onSubmit: (vehicleId: string, input: ServiceCreate) => Promise<unknown>;
}

export function ServiceEntryForm({ vehicles, documents = [], onSubmit }: ServiceEntryFormProps) {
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

  function submit() {
    const costCents = parseEuro(cost);
    const mileageKm = parseInteger(mileage);
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (costCents === undefined) next.cost = 'Bitte einen Betrag wie 149,90 eingeben.';
    if (mileageKm === undefined) next.mileage = 'Bitte eine ganze Zahl eingeben.';
    if (vehicles && !vehicleId) next.vehicle = 'Bitte ein Fahrzeug wählen.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit(vehicleId, {
        type,
        title: title.trim() || SERVICE_TYPE_LABELS[type],
        date,
        mileageKm: mileageKm ?? null,
        costCents: costCents ?? null,
        workshop: workshop.trim() || null,
        notes: notes.trim() || null,
        fileId: fileId || null,
      });
  }

  return (
    <SheetForm submitLabel="Eintragen" note="Passende Erinnerungen werden automatisch zurückgesetzt." onSubmit={submit}>
      {vehicles && (
        <SelectField label="Fahrzeug" options={vehicles.map((v) => [v.id, vehicleTitle(v)] as const)} value={vehicleId} onChange={setVehicleId} error={errors.vehicle} />
      )}
      <SelectField label="Art" options={SERVICE_TYPES.map((t) => [t, SERVICE_TYPE_LABELS[t]] as const)} value={type} onChange={setType} />
      <Field label="Bezeichnung" value={title} onChange={setTitle} placeholder={SERVICE_TYPE_LABELS[type]} maxLength={120} />
      <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
      <Field label="Kilometerstand" value={mileage} onChange={setMileage} error={errors.mileage} inputMode="numeric" />
      <Field label="Kosten" value={cost} onChange={setCost} error={errors.cost} hint="in Euro" inputMode="decimal" />
      <Field label="Werkstatt" value={workshop} onChange={setWorkshop} maxLength={120} />
      {documents.length > 0 && (
        <SelectField
          wide
          label="Beleg"
          options={[
            ['', 'Kein Beleg'],
            ...documents.map((d) => [d.id, `${d.originalName}${d.category ? ` (${DOCUMENT_CATEGORY_LABELS[d.category]})` : ''}`] as const),
          ]}
          value={fileId}
          onChange={setFileId}
        />
      )}
      <Field label="Notiz" value={notes} onChange={setNotes} className="field--wide" />
    </SheetForm>
  );
}
