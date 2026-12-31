import { Link } from 'react-router';
import { COST_KINDS, costOf, describeCostPerKm } from '../../lib/costs';
import { formatWholeEuro } from '../../lib/money';
import type { GarageCosts } from '../../lib/types';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { Section } from '../Section';
import { Table } from '../Table';
import { VehicleLabel } from '../VehicleLabel';

/** What every vehicle has cost in the last twelve months, and what a kilometre with it costs. */
export function CostsByVehicle({ costs: { byVehicle } }: { costs: GarageCosts }) {
  const compact = useCompactLayout();
  return (
    <Section title="Je Fahrzeug in zwölf Monaten">
      <Table label="Kosten je Fahrzeug">
        <thead>
          <tr>
            <th scope="col">Fahrzeug</th>
            {COST_KINDS.map(({ name, label }) => (
              <th key={name} scope="col" className="num table__minor">
                {label}
              </th>
            ))}
            <th scope="col" className="num">
              Summe
            </th>
            <th scope="col" className="num">
              je km
            </th>
          </tr>
        </thead>
        <tbody>
          {byVehicle.map((entry) => (
            <tr key={entry.vehicleId}>
              <th scope="row">
                <Link to={`/vehicles/${entry.vehicleId}`}>
                  <VehicleLabel entry={entry} named={!compact} />
                </Link>
              </th>
              {COST_KINDS.map(({ name }) => (
                <td key={name} className="num table__minor">
                  {formatWholeEuro(costOf(entry, name))}
                </td>
              ))}
              <td className="num">
                <strong>{formatWholeEuro(entry.totalCents)}</strong>
              </td>
              <td className="num">{describeCostPerKm(entry.running) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="muted">Je km: laufende Kosten seit dem ersten Tanken, ohne Umbau und Kaufpreis.</p>
    </Section>
  );
}
