import { useState } from 'react';
import { parseInteger } from '../../lib/format';
import { parseEuro } from '../../lib/money';
import { PART_CATEGORIES, PART_CATEGORY_LABELS, type PartCategory, WISH_PRIORITIES, WISH_PRIORITY_LABELS, type WishCreate, type WishPriority } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

export function WishForm({ onSubmit }: { onSubmit: (input: WishCreate) => Promise<unknown> }) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<PartCategory>('other');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [url, setUrl] = useState('');
  const [priority, setPriority] = useState<WishPriority>('medium');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const priceCents = parseEuro(price);
    const qty = parseInteger(quantity);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    if (priceCents === undefined) next.price = 'Bitte einen Betrag wie 899,00 eingeben.';
    if (!qty || qty < 1) next.quantity = 'Bitte eine Anzahl ab 1 eingeben.';
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) next.url = 'Bitte eine Adresse mit https:// eingeben.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () =>
      onSubmit({
        name: name.trim(),
        brand: brand.trim() || null,
        category,
        priceCents: priceCents ?? null,
        quantity: qty ?? 1,
        url: url.trim() || null,
        priority,
        notes: null,
      });
  }

  return (
    <SheetForm submitLabel="Hinzufügen" note="Später lässt sich der Wunsch in ein Projekt übernehmen." onSubmit={submit}>
      <Field label="Teil" value={name} onChange={setName} error={errors.name} maxLength={120} className="field--wide" />
      <Field label="Marke" value={brand} onChange={setBrand} maxLength={80} />
      <SelectField label="Kategorie" options={PART_CATEGORIES.map((c) => [c, PART_CATEGORY_LABELS[c]] as const)} value={category} onChange={setCategory} />
      <Field label="Preis" value={price} onChange={setPrice} error={errors.price} hint="pro Stück, in Euro" inputMode="decimal" />
      <Field label="Anzahl" value={quantity} onChange={setQuantity} error={errors.quantity} inputMode="numeric" />
      <SelectField label="Priorität" options={WISH_PRIORITIES.map((p) => [p, WISH_PRIORITY_LABELS[p]] as const)} value={priority} onChange={setPriority} />
      <Field label="Link zum Händler" value={url} onChange={setUrl} error={errors.url} type="url" className="field--wide" />
    </SheetForm>
  );
}
