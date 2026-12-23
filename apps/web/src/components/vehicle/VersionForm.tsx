import { useState } from 'react';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

export function VersionForm({ onSubmit }: { onSubmit: (input: { label: string; note: string | null }) => Promise<unknown> }) {
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    setError(label.trim() ? undefined : 'Bitte eine Bezeichnung angeben.');
    return label.trim() ? () => onSubmit({ label: label.trim(), note: note.trim() || null }) : undefined;
  }

  return (
    <SheetForm submitLabel="Speichern" note="Hält Stammdaten und verbaute Teile fest, wie sie gerade sind." onSubmit={submit}>
      <Field label="Bezeichnung *" value={label} onChange={setLabel} error={error} maxLength={120} hint="z. B. „Serie“ oder „Winter 2026“" className="field--wide" />
      <Field label="Notiz" value={note} onChange={setNote} className="field--wide" />
    </SheetForm>
  );
}
