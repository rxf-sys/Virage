import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { formatWholeEuro } from '../../lib/money';
import type { VehicleValue } from '../../lib/types';
import { valuePoints } from '../../lib/valueLine';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { ChartOrTable } from './ChartOrTable';
import { ValueChart, ValueTable } from './ValueChart';

/** What the car is worth, and what it has cost to get there. */
export function ValueSection({ value }: { value: VehicleValue }) {
  const buildTab = <Link to="?tab=build">Umbau</Link>;
  if (valuePoints(value).length === 0) {
    return (
      <Section title="Wert">
        <EmptyNote icon="value">Noch kein Kaufpreis mit Datum und kein Schätzwert. Beides trägst du unter {buildTab} ein.</EmptyNote>
      </Section>
    );
  }
  const latest = value.estimates.at(-1);
  const invested = formatWholeEuro(value.invested.totalCents);
  return (
    <Section
      title="Wert"
      lead={
        latest ? (
          <>
            Zuletzt auf <strong>{formatWholeEuro(latest.valueCents)}</strong> geschätzt ({[latest.source, formatDate(latest.date)].filter(Boolean).join(', ')}).
            Investiert sind {invested}.
          </>
        ) : (
          <>
            Investiert sind <strong>{invested}</strong>. Was der Wagen wert ist, trägst du unter {buildTab} ein.
          </>
        )
      }
    >
      <ChartOrTable chart={<ValueChart value={value} />} table={<ValueTable value={value} />} />
    </Section>
  );
}
