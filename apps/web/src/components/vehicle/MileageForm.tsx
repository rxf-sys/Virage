import { useState } from 'react';
import { formatKm, formatNumber, parseInteger } from '../../lib/format';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface MileageFormProps {
  current: number | null;
  onSubmit: (mileageKm: number) => Promise<unknown>;
}

export function MileageForm({ current, onSubmit }: MileageFormProps) {
  const [mileage, setMileage] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    const mileageKm = parseInteger(mileage);
    const problem =
      mileageKm == null
        ? 'Bitte den Kilometerstand als ganze Zahl eingeben.'
        : current !== null && mileageKm < current
          ? `Bekannt sind schon ${formatKm(current)}. Eine Korrektur geht über „Bearbeiten“.`
          : undefined;
    setError(problem);
    if (mileageKm == null || problem) return undefined;
    return () => onSubmit(mileageKm);
  }

  return (
    <SheetForm submitLabel="Eintragen" onSubmit={submit}>
      <Field label="Kilometerstand" value={mileage} onChange={setMileage} error={error} placeholder={current === null ? undefined : formatNumber(current)} inputMode="numeric" className="field--wide" />
    </SheetForm>
  );
}
