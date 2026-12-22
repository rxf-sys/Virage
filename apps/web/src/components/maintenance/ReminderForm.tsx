import { type FormEvent, useState } from 'react';
import { parseInteger } from '../../lib/format';
import { REMINDER_PRESETS } from '../../lib/maintenance';
import { type ReminderCreate, SERVICE_TYPES, SERVICE_TYPE_LABELS, type ServiceType } from '../../lib/types';
import { Field } from '../Field';

interface ReminderFormProps {
  busy: boolean;
  onSubmit: (input: ReminderCreate) => Promise<boolean>;
}

const intOrEmpty = (value: number | null) => (value === null ? '' : String(value));

export function ReminderForm({ busy, onSubmit }: ReminderFormProps) {
  const [type, setType] = useState<ServiceType>('oil');
  const [title, setTitle] = useState('');
  const [months, setMonths] = useState('');
  const [km, setKm] = useState('');
  const [lastDate, setLastDate] = useState('');
  const [lastKm, setLastKm] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function applyPreset(index: string) {
    const preset = REMINDER_PRESETS[Number(index)];
    if (!preset) return;
    setType(preset.type);
    setTitle(preset.title);
    setMonths(intOrEmpty(preset.intervalMonths));
    setKm(intOrEmpty(preset.intervalKm));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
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
    if (Object.keys(next).length > 0) return;
    const ok = await onSubmit({
      type,
      title: title.trim() || SERVICE_TYPE_LABELS[type],
      intervalMonths: intervalMonths ?? null,
      intervalKm: intervalKm ?? null,
      lastDoneDate: lastDate || null,
      lastDoneKm: lastDoneKm ?? null,
      dueDate: dueDate || null,
      dueKm: null,
    });
    if (ok) {
      setTitle('');
      setMonths('');
      setKm('');
      setLastDate('');
      setLastKm('');
      setDueDate('');
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label="Erinnerung anlegen">
      <div className="inline-form__grid">
        <div className="field">
          <label className="field__label" htmlFor="reminder-preset">
            Vorlage
          </label>
          <span className="select">
            <select id="reminder-preset" defaultValue="" onChange={(e) => applyPreset(e.target.value)}>
              <option value="">Eigene Erinnerung</option>
              {REMINDER_PRESETS.map((p, i) => (
                <option key={p.title} value={i}>
                  {p.title}
                </option>
              ))}
            </select>
          </span>
          <span className="field__hint">Richtwerte, bitte mit dem Serviceplan abgleichen</span>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="reminder-type">
            Art
          </label>
          <span className="select">
            <select id="reminder-type" value={type} onChange={(e) => setType(e.target.value as ServiceType)}>
              {SERVICE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SERVICE_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <Field label="Bezeichnung" value={title} onChange={setTitle} placeholder={SERVICE_TYPE_LABELS[type]} maxLength={120} />
        <Field label="Alle … Monate" value={months} onChange={setMonths} error={errors.months} inputMode="numeric" />
        <Field label="Alle … km" value={km} onChange={setKm} error={errors.km} inputMode="numeric" />
        <Field label="Zuletzt erledigt am" type="date" value={lastDate} onChange={setLastDate} />
        <Field label="Zuletzt bei km" value={lastKm} onChange={setLastKm} error={errors.lastKm} inputMode="numeric" />
        <Field label="Oder fällig am" type="date" value={dueDate} onChange={setDueDate} error={errors.dueDate} hint="z. B. HU laut Plakette" />
      </div>
      <div className="inline-form__footer">
        <span />
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Erinnerung anlegen
        </button>
      </div>
    </form>
  );
}
