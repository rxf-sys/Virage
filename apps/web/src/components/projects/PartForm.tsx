import { useState } from 'react';
import { parseEuro } from '../../lib/money';
import { PART_CATEGORIES, PART_CATEGORY_LABELS, type PartCategory } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface PartInput {
  name: string;
  brand: string | null;
  partNumber: string | null;
  category: PartCategory;
  priceCents: number | null;
  quantity: number;
  needsApproval: boolean;
}

export function PartForm({ onSubmit }: { onSubmit: (input: PartInput) => Promise<unknown> }) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [category, setCategory] = useState<PartCategory>('other');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [needsApproval, setNeedsApproval] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const priceCents = parseEuro(price);
    const qty = Number(quantity);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen angeben.';
    if (priceCents === undefined) next.price = 'Bitte einen Betrag wie 89,90 eingeben.';
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) next.quantity = 'Ganze Zahl von 1 bis 999.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        name: name.trim(),
        brand: brand.trim() || null,
        partNumber: partNumber.trim() || null,
        category,
        priceCents: priceCents ?? null,
        quantity: qty,
        needsApproval,
      });
  }

  return (
    <SheetForm submitLabel="Hinzufügen" onSubmit={submit}>
      <Field label="Name *" value={name} onChange={setName} error={errors.name} maxLength={120} className="field--wide" />
      <Field label="Hersteller" value={brand} onChange={setBrand} maxLength={60} />
      <Field label="Teilenummer" value={partNumber} onChange={setPartNumber} maxLength={60} />
      <SelectField label="Kategorie" options={PART_CATEGORIES.map((c) => [c, PART_CATEGORY_LABELS[c]] as const)} value={category} onChange={setCategory} />
      <Field label="Menge" value={quantity} onChange={setQuantity} error={errors.quantity} inputMode="numeric" />
      <Field label="Stückpreis" value={price} onChange={setPrice} error={errors.price} hint="in Euro" inputMode="decimal" />
      <label className="checkbox field--wide">
        <input type="checkbox" checked={needsApproval} onChange={(e) => setNeedsApproval(e.target.checked)} />
        Eintragung oder Gutachten nötig
      </label>
    </SheetForm>
  );
}
