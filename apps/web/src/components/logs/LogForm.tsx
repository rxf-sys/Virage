import { useState } from 'react';
import type { VersionSummary } from '../../lib/types';
import { FileField } from '../FileField';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface LogFormProps {
  versions: VersionSummary[];
  onSubmit: (files: File[], versionId: string | undefined) => Promise<unknown>;
}

export function LogForm({ versions, onSubmit }: LogFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [versionId, setVersionId] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    setError(files.length === 0 ? 'Bitte eine CSV-Datei wählen.' : undefined);
    return files.length === 0 ? undefined : () => onSubmit(files, versionId || undefined);
  }

  return (
    <SheetForm submitLabel="Hochladen" onSubmit={submit}>
      <FileField label="CSV-Dateien aus VCDS" accept=".csv,text/csv" onChange={setFiles} error={error} />
      {versions.length > 0 && (
        <SelectField
          wide
          label="Version des Umbaus"
          options={[['', 'Ohne Version'], ...versions.map((v) => [v.id, `V${v.number} · ${v.label}`] as const)]}
          value={versionId}
          onChange={setVersionId}
        />
      )}
    </SheetForm>
  );
}
