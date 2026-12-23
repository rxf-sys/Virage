import { FIXED_COST_KINDS, PAYMENT_INTERVALS, vehicleTax } from '@virage/shared';
import { useState } from 'react';
import { describeTax, FIXED_COST_LABELS, INTERVAL_LABELS } from '../../lib/fixedCosts';
import { isoToday } from '../../lib/maintenance';
import { centsToInput, parseEuro } from '../../lib/money';
import type { FixedCost, FixedCostCreate, FixedCostKind, Vehicle } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface FixedCostFormProps {
  vehicle: Vehicle;
  /** The cost to change; without it the form adds one. */
  cost?: FixedCost;
  onSubmit: (input: FixedCostCreate) => Promise<unknown>;
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export function FixedCostForm({ vehicle, cost, onSubmit }: FixedCostFormProps) {
  const [kind, setKind] = useState<FixedCostKind>(cost?.kind ?? 'insurance');
  const [title, setTitle] = useState(cost?.title ?? '');
  const [amount, setAmount] = useState(() => centsToInput(cost?.amountCents ?? null));
  const [interval, setInterval] = useState(String(cost?.intervalMonths ?? 12));
  const [startsOn, setStartsOn] = useState(cost?.startsOn ?? isoToday());
  const [endsOn, setEndsOn] = useState(cost?.endsOn ?? '');
  const [notes, setNotes] = useState(cost?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function chooseKind(next: FixedCostKind) {
    setKind(next);
    const tax = vehicleTax(vehicle, isoToday());
    if (next !== 'tax' || amount !== '' || tax.status !== 'taxed') return;
    setAmount(centsToInput(tax.cents));
    setInterval('12');
  }

  function submit() {
    const amountCents = parseEuro(amount);
    const next: Record<string, string> = {};
    if (amountCents == null) next.amount = 'Bitte den Betrag eingeben, z. B. 215,00.';
    if (!isDate(startsOn)) next.startsOn = 'Bitte ein Datum wählen.';
    if (endsOn && (!isDate(endsOn) || endsOn < startsOn)) next.endsOn = 'Das Ende liegt vor der ersten Zahlung.';
    setErrors(next);
    if (amountCents == null || Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        kind,
        title: title.trim() || FIXED_COST_LABELS[kind],
        amountCents,
        intervalMonths: PAYMENT_INTERVALS.find((months) => String(months) === interval)!,
        startsOn,
        endsOn: endsOn || null,
        notes: notes.trim() || null,
      });
  }

  return (
    <SheetForm submitLabel={cost ? 'Speichern' : 'Eintragen'} onSubmit={submit} note="Ändert sich ein Beitrag, trage beim alten ein Ende ein und lege einen neuen an. So stimmen die Kosten früherer Jahre.">
      <SelectField label="Art" options={FIXED_COST_KINDS.map((k) => [k, FIXED_COST_LABELS[k]] as const)} value={kind} onChange={chooseKind} hint={kind === 'tax' ? describeTax(vehicle, isoToday()) : undefined} wide />
      <Field label="Bezeichnung" value={title} onChange={setTitle} placeholder={FIXED_COST_LABELS[kind]} maxLength={120} className="field--wide" />
      <Field label="Betrag" value={amount} onChange={setAmount} error={errors.amount} hint="in Euro je Zahlung" inputMode="decimal" />
      <SelectField label="Zahlung" options={PAYMENT_INTERVALS.map((months) => [String(months), INTERVAL_LABELS[months]!] as const)} value={interval} onChange={setInterval} />
      <Field label="Erste Zahlung" type="date" value={startsOn} onChange={setStartsOn} error={errors.startsOn} />
      <Field label="Ende" type="date" value={endsOn} onChange={setEndsOn} error={errors.endsOn} hint="leer, solange es läuft" />
      <Field label="Notiz" value={notes} onChange={setNotes} className="field--wide" />
    </SheetForm>
  );
}
