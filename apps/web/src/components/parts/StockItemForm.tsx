import { useState } from 'react';
import { vehicleTitle } from '../../lib/format';
import { centsToInput, parseEuro } from '../../lib/money';
import { amountInput, parseAmount, STOCK_UNIT_LABELS } from '../../lib/stock';
import { STOCK_UNITS, type StockCreate, type StockItem, type StockUnit, type Vehicle } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface StockItemFormProps {
  item?: StockItem;
  vehicles: Vehicle[];
  onSubmit: (input: StockCreate) => Promise<unknown>;
}

export function StockItemForm({ item, vehicles, onSubmit }: StockItemFormProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [partNumber, setPartNumber] = useState(item?.partNumber ?? '');
  const [unit, setUnit] = useState<StockUnit>(item?.unit ?? 'piece');
  const [amount, setAmount] = useState(amountInput(item?.amountMilli ?? null));
  const [minAmount, setMinAmount] = useState(amountInput(item?.minAmountMilli ?? null));
  const [price, setPrice] = useState(centsToInput(item?.priceCents ?? null));
  const [place, setPlace] = useState(item?.place ?? '');
  const [vehicleId, setVehicleId] = useState(item?.vehicleId ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const amountMilli = parseAmount(amount, unit);
    const minAmountMilli = parseAmount(minAmount, unit);
    const priceCents = parseEuro(price);
    const example = unit === 'piece' ? 'Bitte eine ganze Zahl eingeben.' : 'Bitte eine Menge wie 4,5 eingeben.';
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    if (amountMilli == null) next.amount = example;
    if (minAmountMilli === undefined) next.minAmount = example;
    if (priceCents === undefined) next.price = 'Bitte einen Betrag wie 12,90 eingeben.';
    setErrors(next);
    if (amountMilli == null || Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        name: name.trim(),
        brand: brand.trim() || null,
        partNumber: partNumber.trim() || null,
        unit,
        amountMilli,
        // A minimum of nothing is none.
        minAmountMilli: minAmountMilli || null,
        priceCents: priceCents ?? null,
        place: place.trim() || null,
        vehicleId: vehicleId || null,
        notes: notes.trim() || null,
      });
  }

  return (
    <SheetForm submitLabel={item ? 'Speichern' : 'Hinzufügen'} onSubmit={submit}>
      <Field label="Bezeichnung" value={name} onChange={setName} error={errors.name} placeholder="Motoröl 5W-30" maxLength={120} className="field--wide" />
      <Field label="Marke" value={brand} onChange={setBrand} maxLength={60} />
      <Field label="Teilenummer" value={partNumber} onChange={setPartNumber} maxLength={60} />
      <SelectField label="Einheit" options={STOCK_UNITS.map((u) => [u, STOCK_UNIT_LABELS[u]] as const)} value={unit} onChange={setUnit} />
      <Field label="Bestand" value={amount} onChange={setAmount} error={errors.amount} inputMode="decimal" />
      <Field label="Mindestbestand" value={minAmount} onChange={setMinAmount} error={errors.minAmount} hint="darunter auf der Einkaufsliste" inputMode="decimal" />
      <Field label="Preis" value={price} onChange={setPrice} error={errors.price} hint="pro Einheit, in Euro" inputMode="decimal" />
      <SelectField label="Fahrzeug" options={[['', 'Für alle'], ...vehicles.map((v) => [v.id, vehicleTitle(v)] as const)]} value={vehicleId} onChange={setVehicleId} />
      <Field label="Lagerort" value={place} onChange={setPlace} maxLength={120} />
      <Field label="Notiz" value={notes} onChange={setNotes} className="field--wide" />
    </SheetForm>
  );
}
