import { useState } from 'react';
import { numberInput, parseNumber } from '../../lib/number';
import { GAUGE_STYLE_LABELS } from '../../lib/obd/labels';
import type { PidDefinition } from '../../lib/obd/pids';
import { type Dashboard, type DashboardInput, GAUGE_STYLES, type GaugeStyle, MAX_GAUGES } from '../../lib/types';
import { Field } from '../Field';
import { SelectField } from '../SelectField';
import { SheetForm } from '../Sheet';

interface Row {
  key: number;
  pid: string;
  style: GaugeStyle;
  warnFrom: string;
}

interface DashboardFormProps {
  dashboard?: Dashboard;
  /** Values to choose from. */
  definitions: PidDefinition[];
  onSubmit: (input: DashboardInput) => Promise<unknown>;
}

const FIRST: Omit<Row, 'key'>[] = [
  { pid: '0C', style: 'dial', warnFrom: '' },
  { pid: '05', style: 'number', warnFrom: '' },
];

export function DashboardForm({ dashboard, definitions, onSubmit }: DashboardFormProps) {
  const [name, setName] = useState(dashboard?.name ?? '');
  const [rows, setRows] = useState<Row[]>(() =>
    (dashboard?.gauges.map((gauge) => ({ ...gauge, warnFrom: numberInput(gauge.warnFrom) })) ?? FIRST).map((row, key) => ({ ...row, key })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const change = (key: number, patch: Partial<Row>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const unused = definitions.find(({ pid }) => !rows.some((row) => row.pid === pid));

  function submit() {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    const gauges = rows.map(({ key, pid, style, warnFrom }, index) => {
      const limit = parseNumber(warnFrom);
      if (limit === undefined) next[`warn${key}`] = 'Bitte eine Zahl eingeben.';
      if (rows.findIndex((row) => row.pid === pid) !== index) next[`pid${key}`] = 'Dieser Messwert ist schon dabei.';
      return { pid, style, warnFrom: limit ?? null };
    });
    setErrors(next);
    return Object.keys(next).length > 0 ? undefined : () => onSubmit({ name: name.trim(), gauges });
  }

  return (
    <SheetForm submitLabel={dashboard ? 'Speichern' : 'Anlegen'} onSubmit={submit}>
      <Field label="Name" value={name} onChange={setName} error={errors.name} placeholder="Rennstrecke" maxLength={60} className="field--wide" />
      {rows.map((row, index) => (
        <fieldset key={row.key} className="gauge-fields field--wide">
          <legend className="field__label">Anzeige {index + 1}</legend>
          <SelectField
            label="Messwert"
            options={definitions.map((def) => [def.pid, def.name] as const)}
            value={row.pid}
            onChange={(pid) => change(row.key, { pid })}
            error={errors[`pid${row.key}`]}
          />
          <SelectField label="Darstellung" options={GAUGE_STYLES.map((s) => [s, GAUGE_STYLE_LABELS[s]] as const)} value={row.style} onChange={(style) => change(row.key, { style })} />
          <Field
            label="Warnung ab"
            value={row.warnFrom}
            onChange={(warnFrom) => change(row.key, { warnFrom })}
            error={errors[`warn${row.key}`]}
            hint={['optional', definitions.find(({ pid }) => pid === row.pid)?.unit].filter(Boolean).join(', in ')}
          />
          {rows.length > 1 && (
            <button type="button" className="btn btn--small" aria-label={`Anzeige ${index + 1} entfernen`} onClick={() => setRows(rows.filter((other) => other !== row))}>
              Entfernen
            </button>
          )}
        </fieldset>
      ))}
      {rows.length < MAX_GAUGES && unused && (
        <div className="field--wide">
          <button
            type="button"
            className="btn"
            onClick={() => setRows([...rows, { key: Math.max(...rows.map((row) => row.key)) + 1, pid: unused.pid, style: 'bar', warnFrom: '' }])}
          >
            Anzeige hinzufügen
          </button>
        </div>
      )}
    </SheetForm>
  );
}
