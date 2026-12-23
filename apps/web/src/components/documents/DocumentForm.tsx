import { useState } from 'react';
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS, type DocumentCategory } from '../../lib/types';
import { FileField } from '../FileField';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

export function DocumentForm({ onSubmit }: { onSubmit: (files: File[], category: DocumentCategory) => Promise<unknown> }) {
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<DocumentCategory>('registration');
  const [error, setError] = useState<string>();

  function submit() {
    setError(files.length === 0 ? 'Bitte eine PDF-Datei wählen.' : undefined);
    return files.length === 0 ? undefined : () => onSubmit(files, category);
  }

  return (
    <SheetForm submitLabel="Hochladen" note="Ein Ablaufdatum lässt sich danach im Menü des Dokuments festlegen." onSubmit={submit}>
      <FileField label="PDF-Dateien" accept="application/pdf" onChange={setFiles} error={error} />
      <SelectField wide label="Kategorie" options={DOCUMENT_CATEGORIES.map((c) => [c, DOCUMENT_CATEGORY_LABELS[c]] as const)} value={category} onChange={setCategory} />
    </SheetForm>
  );
}
