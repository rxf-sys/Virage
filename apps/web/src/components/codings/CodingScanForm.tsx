import { useState } from 'react';
import type { VersionSummary } from '../../lib/types';
import { FileField } from '../FileField';
import { SheetForm } from '../Sheet';
import { VersionField } from '../VersionField';

interface CodingScanFormProps {
  versions: VersionSummary[];
  onSubmit: (files: File[], versionId: string | undefined) => Promise<unknown>;
}

export function CodingScanForm({ versions, onSubmit }: CodingScanFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [versionId, setVersionId] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    setError(files.length === 0 ? 'Bitte ein Protokoll wählen.' : undefined);
    return files.length === 0 ? undefined : () => onSubmit(files, versionId || undefined);
  }

  return (
    <SheetForm submitLabel="Hochladen" onSubmit={submit}>
      <FileField label="Protokolle aus VCDS" accept=".txt,text/plain" onChange={setFiles} error={error} />
      <VersionField versions={versions} value={versionId} onChange={setVersionId} />
    </SheetForm>
  );
}
