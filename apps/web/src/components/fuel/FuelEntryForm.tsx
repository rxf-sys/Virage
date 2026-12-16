import { type FormEvent, useState } from 'react';
import { parseInteger } from '../../lib/format';
import { parseLitres } from '../../lib/fuel';
import { isoToday } from '../../lib/maintenance';
import { parseEuro } from '../../lib/money';
import type { FuelEntryInput } from '../../lib/types';
import { Field } from '../Field';

interface FuelEntryFormProps {
  busy: boolean;
  onSubmit: (input: FuelEntryInput) => Promise<boolean>;
}

export function FuelEntryForm({ busy, onSubmit }: FuelEntryFormProps) {
  const [date, setDate] = useState(isoToday());
  const [mileage, setMileage] = useState('');
  const [volume, setVolume] = useState('');
  const [total, setTotal] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [station, setStation] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const mileageKm = parseInteger(mileage);
    const volumeMl = parseLitres(volume);
    const totalCents = parseEuro(total);
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (mileageKm == null) next.mileage = 'Bitte den Kilometerstand als ganze Zahl eingeben.';
    if (volumeMl == null) next.volume = 'Bitte die Menge in Litern eingeben, z. B. 45,2.';
    if (totalCents == null) next.total = 'Bitte den Betrag eingeben, z. B. 79,90.';
    setErrors(next);
    if (mileageKm == null || volumeMl == null || totalCents == null || Object.keys(next).length > 0) return;
    const ok = await onSubmit({
      date,
      mileageKm,
      volumeMl,
      totalCents,
      fullTank,
      station: station.trim() || null,
      notes: notes.trim() || null,
    });
    if (ok) {
      setMileage('');
      setVolume('');
      setTotal('');
      setNotes('');
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label="Tankfüllung eintragen">
      <div className="inline-form__grid">
        <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
        <Field label="Kilometerstand" value={mileage} onChange={setMileage} error={errors.mileage} inputMode="numeric" />
        <Field label="Menge" value={volume} onChange={setVolume} error={errors.volume} hint="in Litern" inputMode="decimal" />
        <Field label="Betrag" value={total} onChange={setTotal} error={errors.total} hint="in Euro" inputMode="decimal" />
        <Field label="Tankstelle" value={station} onChange={setStation} maxLength={120} />
        <Field label="Notiz" value={notes} onChange={setNotes} />
      </div>
      <div className="inline-form__footer">
        <label className="checkbox">
          <input type="checkbox" checked={fullTank} onChange={(e) => setFullTank(e.target.checked)} />
          Vollgetankt
        </label>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Eintragen
        </button>
      </div>
    </form>
  );
}
