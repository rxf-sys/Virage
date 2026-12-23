import { useState } from 'react';
import { type Hotspot, type HotspotCreate, type Part, PART_STATUS_LABELS } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

export type HotspotValues = Omit<HotspotCreate, 'x' | 'y' | 'z'>;

interface HotspotFormProps {
  initial?: Hotspot;
  parts: Part[];
  onSubmit: (input: HotspotValues) => Promise<unknown>;
}

export function HotspotForm({ initial, parts, onSubmit }: HotspotFormProps) {
  const [label, setLabel] = useState(initial?.label ?? '');
  const [partId, setPartId] = useState(initial?.part?.id ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState<string>();

  function choosePart(id: string) {
    setPartId(id);
    // Prefill the label from the part unless the user already typed one.
    const part = parts.find((p) => p.id === id);
    if (part && !label.trim()) setLabel(part.name.slice(0, 80));
  }

  function submit() {
    if (!label.trim()) {
      setError('Bitte eine Bezeichnung eingeben.');
      return undefined;
    }
    setError(undefined);
    return () => onSubmit({ label: label.trim(), partId: partId || null, note: note.trim() || null });
  }

  return (
    <SheetForm submitLabel="Speichern" onSubmit={submit}>
      <Field label="Bezeichnung" value={label} onChange={setLabel} error={error} maxLength={80} placeholder="z. B. Bremse vorne links" className="field--wide" />
      <SelectField
        label="Teil"
        options={[['', 'Kein Teil verknüpft'], ...parts.map((p) => [p.id, `${p.name} · ${PART_STATUS_LABELS[p.status]}`] as const)]}
        value={partId}
        onChange={choosePart}
      />
      <Field label="Notiz" value={note} onChange={setNote} multiline maxLength={2000} className="field--wide" />
    </SheetForm>
  );
}
