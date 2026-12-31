import { useQuery } from '@tanstack/react-query';
import type { CSSProperties } from 'react';
import { describeCostPerKm } from '../../lib/costs';
import { kwToPs } from '../../lib/format';
import { formatWholeEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import type { Vehicle } from '../../lib/types';

interface LineFactsProps {
  vehicle: Vehicle;
  /** The last ones are those that change while driving. */
  limit?: number;
  style?: CSSProperties;
}

/** What is known about the car right now, in a few numbers. */
export function LineFacts({ vehicle: { id, powerKw }, limit = 4, style }: LineFactsProps) {
  const { data: fuel } = useQuery(queries.vehicleFuel(id));
  const { data: costs } = useQuery(queries.vehicleCosts(id));
  const { data: value } = useQuery(queries.vehicleValue(id));
  const consumption = fuel?.stats.avgLitresPer100Km ?? null;
  const perKm = describeCostPerKm(costs?.running ?? null);
  const estimate = value?.estimates.at(-1);

  const facts = [
    powerKw !== null && ['Leistung', `${kwToPs(powerKw)} PS`],
    consumption !== null && ['auf 100 km', `${consumption.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} l`],
    perKm && ['je Kilometer', perKm],
    estimate && ['geschätzter Wert', formatWholeEuro(estimate.valueCents)],
  ].filter((fact): fact is [string, string] => Boolean(fact));

  if (facts.length === 0) return null;
  return (
    <dl className="line__facts" style={style}>
      {facts.slice(-limit).map(([label, text]) => (
        <div key={label} className="line__fact">
          <dt>{label}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}
