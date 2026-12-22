import { useState } from 'react';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface ExpiryFormProps {
  expiresOn: string | null;
  onSubmit: (expiresOn: string | null) => Promise<unknown>;
}

export function ExpiryForm({ expiresOn, onSubmit }: ExpiryFormProps) {
  const [date, setDate] = useState(expiresOn ?? '');
  return (
    <SheetForm submitLabel="Speichern" note="Ohne Datum gilt das Dokument unbegrenzt." onSubmit={() => () => onSubmit(date || null)}>
      <Field label="Gültig bis" type="date" value={date} onChange={setDate} className="field--wide" />
    </SheetForm>
  );
}
