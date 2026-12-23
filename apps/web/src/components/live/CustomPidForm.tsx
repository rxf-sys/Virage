import { useState } from 'react';
import { numberInput, parseNumber } from '../../lib/number';
import { HEADERS } from '../../lib/obd/labels';
import { compileFormula, type CustomPid, type CustomPidInput } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

const NUMBER_ERROR = 'Bitte eine Zahl eingeben.';

export function CustomPidForm({ pid, onSubmit }: { pid?: CustomPid; onSubmit: (input: CustomPidInput) => Promise<unknown> }) {
  const [name, setName] = useState(pid?.name ?? '');
  const [unit, setUnit] = useState(pid?.unit ?? '');
  const [request, setRequest] = useState(pid?.request ?? '');
  const [header, setHeader] = useState(pid?.header ?? '');
  const [formula, setFormula] = useState(pid?.formula ?? '');
  const [min, setMin] = useState(numberInput(pid?.min ?? 0));
  const [max, setMax] = useState(numberInput(pid?.max ?? 100));
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const code = request.replace(/\s/g, '').toUpperCase();
    const from = parseNumber(min);
    const to = parseNumber(max);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    if (!/^(01[0-9A-F]{2}|21[0-9A-F]{2}|22[0-9A-F]{4})$/.test(code)) next.request = 'Bitte eine Leseanfrage wie 22F40C eingeben (Dienst 01, 21 oder 22).';
    if (!compileFormula(formula)) next.formula = 'Bitte eine Formel wie (A*256+B)/10 eingeben.';
    if (from == null) next.min = NUMBER_ERROR;
    if (to == null) next.max = NUMBER_ERROR;
    else if (from != null && to <= from) next.max = 'Bitte mehr als das Minimum eingeben.';
    setErrors(next);
    if (from == null || to == null || Object.keys(next).length > 0) return undefined;
    return () => onSubmit({ name: name.trim(), unit: unit.trim(), request: code, header: header || null, formula: formula.trim(), min: from, max: to });
  }

  return (
    <SheetForm submitLabel={pid ? 'Speichern' : 'Anlegen'} note="Virage liest nur. Welche Anfragen dein Steuergerät kennt, hängt vom Motor und seiner Software ab." onSubmit={submit}>
      <Field label="Name" value={name} onChange={setName} error={errors.name} placeholder="Ladedruck Ist" maxLength={60} />
      <Field label="Einheit" value={unit} onChange={setUnit} placeholder="hPa" maxLength={12} />
      <Field label="Anfrage" value={request} onChange={setRequest} error={errors.request} hint="hexadezimal, zum Beispiel 22F40C" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
      <SelectField label="Steuergerät" options={HEADERS} value={header} onChange={setHeader} />
      <Field
        label="Formel"
        value={formula}
        onChange={setFormula}
        error={errors.formula}
        hint="A bis D sind die Bytes der Antwort, signed(A) ist eins mit Vorzeichen"
        placeholder="(A*256+B)/10"
        maxLength={120}
        autoCorrect="off"
        spellCheck={false}
        className="field--wide"
      />
      <Field label="Minimum" value={min} onChange={setMin} error={errors.min} />
      <Field label="Maximum" value={max} onChange={setMax} error={errors.max} />
    </SheetForm>
  );
}
