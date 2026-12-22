import { useState } from 'react';
import { parseInteger } from '../../lib/format';
import { REMINDER_PRESETS } from '../../lib/maintenance';
import { type ReminderCreate, SERVICE_TYPES, SERVICE_TYPE_LABELS, type ServiceType } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

const intOrEmpty = (value: number | null) => (value === null ? '' : String(value));

export function ReminderForm({ onSubmit }: { onSubmit: (input: ReminderCreate) => Promise<unknown> }) {
  const [preset, setPreset] = useState('');
  const [type, setType] = useState<ServiceType>('oil');
  const [title, setTitle] = useState('');
  const [months, setMonths] = useState('');
  const [km, setKm] = useState('');
  const [lastDate, setLastDate] = useState('');
  const [lastKm, setLastKm] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function applyPreset(name: string) {
    setPreset(name);
    const chosen = REMINDER_PRESETS.find((p) => p.title === name);
    if (!chosen) return;
    setType(chosen.type);
    setTitle(chosen.title);
    setMonths(intOrEmpty(chosen.intervalMonths));
    setKm(intOrEmpty(chosen.intervalKm));
  }

  function submit() {
    const intervalMonths = parseInteger(months);
    const intervalKm = parseInteger(km);
    const lastDoneKm = parseInteger(lastKm);
    const next: Record<string, string> = {};
    if (intervalMonths === undefined || (intervalMonths !== null && (intervalMonths < 1 || intervalMonths > 240))) {
      next.months = 'Ganze Zahl von 1 bis 240.';
    }
    if (intervalKm === undefined || (intervalKm !== null && intervalKm < 100)) next.km = 'Mindestens 100 km.';
    if (lastDoneKm === undefined) next.lastKm = 'Bitte eine ganze Zahl eingeben.';
    if (!months && !km && !dueDate) next.dueDate = 'Intervall oder Fälligkeitsdatum angeben.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        type,
        title: title.trim() || SERVICE_TYPE_LABELS[type],
        intervalMonths: intervalMonths ?? null,
        intervalKm: intervalKm ?? null,
        lastDoneDate: lastDate || null,
        lastDoneKm: lastDoneKm ?? null,
        dueDate: dueDate || null,
        dueKm: null,
      });
  }

  return (
    <SheetForm submitLabel="Anlegen" onSubmit={submit}>
      <SelectField
        label="Vorlage"
        options={[['', 'Eigene Erinnerung'], ...REMINDER_PRESETS.map((p) => [p.title, p.title] as const)]}
        value={preset}
        onChange={applyPreset}
        hint="Richtwerte, bitte mit dem Serviceplan abgleichen"
      />
      <SelectField label="Art" options={SERVICE_TYPES.map((t) => [t, SERVICE_TYPE_LABELS[t]] as const)} value={type} onChange={setType} />
      <Field label="Bezeichnung" value={title} onChange={setTitle} placeholder={SERVICE_TYPE_LABELS[type]} maxLength={120} className="field--wide" />
      <Field label="Alle … Monate" value={months} onChange={setMonths} error={errors.months} inputMode="numeric" />
      <Field label="Alle … km" value={km} onChange={setKm} error={errors.km} inputMode="numeric" />
      <Field label="Zuletzt erledigt am" type="date" value={lastDate} onChange={setLastDate} />
      <Field label="Zuletzt bei km" value={lastKm} onChange={setLastKm} error={errors.lastKm} inputMode="numeric" />
      <Field label="Oder fällig am" type="date" value={dueDate} onChange={setDueDate} error={errors.dueDate} hint="z. B. HU laut Plakette" />
    </SheetForm>
  );
}
