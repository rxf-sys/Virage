import type { VersionSummary } from '../lib/types';
import { SelectField } from './SelectField';

interface VersionFieldProps {
  versions: VersionSummary[];
  value: string;
  onChange: (versionId: string) => void;
}

/** The state of the build an upload belongs to; left out as long as there is none. */
export function VersionField({ versions, value, onChange }: VersionFieldProps) {
  if (versions.length === 0) return null;
  return (
    <SelectField
      wide
      label="Version des Umbaus"
      options={[['', 'Ohne Version'], ...versions.map((v) => [v.id, `V${v.number} · ${v.label}`] as const)]}
      value={value}
      onChange={onChange}
    />
  );
}
