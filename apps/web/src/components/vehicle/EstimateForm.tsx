import { useState } from 'react';
import { isoToday } from '../../lib/maintenance';
import { parseEuro } from '../../lib/money';
import type { EstimateCreate } from '../../lib/types';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

export function EstimateForm({ onSubmit }: { onSubmit: (input: EstimateCreate) => Promise<unknown> }) {
  const [date, setDate] = useState(isoToday);
  const [value, setValue] = useState('');
  const [source, setSource] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const valueCents = parseEuro(value);
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (valueCents == null) next.value = 'Bitte einen Betrag wie 21.500,00 eingeben.';
    setErrors(next);
    if (valueCents == null || Object.keys(next).length > 0) return undefined;
    return () => onSubmit({ date, valueCents, source: source.trim() || null, notes: null });
  }

  return (
    <SheetForm submitLabel="Eintragen" note="Der Wert wird mit der bis zu diesem Datum investierten Summe verglichen." onSubmit={submit}>
      <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
      <Field label="Schätzwert" value={value} onChange={setValue} error={errors.value} hint="in Euro" inputMode="decimal" />
      <Field label="Quelle" value={source} onChange={setSource} hint="z. B. mobile.de, DAT, Gutachten" maxLength={120} className="field--wide" />
    </SheetForm>
  );
}
