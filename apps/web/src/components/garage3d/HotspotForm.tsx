import { type FormEvent, useState } from 'react';
import { type Hotspot, type HotspotCreate, type Part, PART_STATUS_LABELS } from '../../lib/types';
import { Field } from '../Field';

export type HotspotValues = Omit<HotspotCreate, 'x' | 'y' | 'z'>;

interface HotspotFormProps {
  initial?: Hotspot;
  parts: Part[];
  busy: boolean;
  submitLabel: string;
  onSubmit: (input: HotspotValues) => Promise<boolean>;
  onCancel: () => void;
}

export function HotspotForm({ initial, parts, busy, submitLabel, onSubmit, onCancel }: HotspotFormProps) {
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!label.trim()) {
      setError('Bitte eine Bezeichnung eingeben.');
      return;
    }
    setError(undefined);
    await onSubmit({ label: label.trim(), partId: partId || null, note: note.trim() || null });
  }

  return (
    <form className="inline-form hotspot-form" onSubmit={submit} noValidate aria-label={submitLabel}>
      <Field label="Bezeichnung" value={label} onChange={setLabel} error={error} maxLength={80} placeholder="z. B. Bremse vorne links" />
      <div className="field">
        <label className="field__label" htmlFor="hotspot-part">
          Teil
        </label>
        <span className="select">
          <select id="hotspot-part" value={partId} onChange={(e) => choosePart(e.target.value)}>
            <option value="">Kein Teil verknüpft</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {PART_STATUS_LABELS[p.status]}
              </option>
            ))}
          </select>
        </span>
      </div>
      <Field label="Notiz" value={note} onChange={setNote} multiline maxLength={2000} />
      <div className="inline-form__footer">
        <button type="button" className="btn" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
