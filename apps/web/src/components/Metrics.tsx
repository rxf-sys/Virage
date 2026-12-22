import type { ReactNode } from 'react';

export interface Metric {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/** Headline numbers side by side on the surface they belong to. */
export function Metrics({ items }: { items: Metric[] }) {
  return (
    <dl className="metrics">
      {items.map(({ label, value, note }) => (
        <div key={label} className="metric">
          <dt>{label}</dt>
          <dd className="metric__value">{value}</dd>
          {note && <dd className="metric__note">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
