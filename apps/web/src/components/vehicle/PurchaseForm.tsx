import { useState } from 'react';
import { centsToInput, parseEuro } from '../../lib/money';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface PurchaseFormProps {
  priceCents: number | null;
  date: string | null;
  onSubmit: (priceCents: number | null, date: string | null) => Promise<unknown>;
}

export function PurchaseForm({ priceCents, date: savedDate, onSubmit }: PurchaseFormProps) {
  const [price, setPrice] = useState(() => centsToInput(priceCents));
  const [date, setDate] = useState(savedDate ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const cents = parseEuro(price);
    const next: Record<string, string> = {};
    if (cents === undefined) next.price = 'Bitte einen Betrag wie 25.000,00 eingeben.';
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Bitte ein gültiges Datum wählen.';
    setErrors(next);
    if (cents === undefined || Object.keys(next).length > 0) return undefined;
    return () => onSubmit(cents, date || null);
  }

  return (
    <SheetForm submitLabel="Speichern" onSubmit={submit}>
      <Field label="Kaufpreis" value={price} onChange={setPrice} error={errors.price} hint="in Euro, leer für keinen" inputMode="decimal" />
      <Field label="Kaufdatum" type="date" value={date} onChange={setDate} error={errors.date} />
    </SheetForm>
  );
}
