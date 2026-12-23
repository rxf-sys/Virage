import { useQuery } from '@tanstack/react-query';
import { formatDate, formatNumber } from '../../lib/format';
import { formatCentsPerKm } from '../../lib/fuel';
import { queries } from '../../lib/queries';
import type { RunningCosts } from '../../lib/types';
import { CostOverview } from '../maintenance/CostOverview';
import { Metrics } from '../Metrics';
import { Section } from '../Section';

export function VehicleCosts({ vehicleId }: { vehicleId: string }) {
  const costs = useQuery(queries.vehicleCosts(vehicleId));
  return (
    <Section title="Kosten" query={costs}>
      {costs.data && (
        <>
          <CostOverview costs={costs.data} />
          {costs.data.running && <CostsPerKm running={costs.data.running} />}
        </>
      )}
    </Section>
  );
}

function CostsPerKm({ running }: { running: RunningCosts }) {
  const { from, to, distanceKm, fuelCentsPerKm, serviceCentsPerKm, fixedCentsPerKm } = running;
  return (
    <>
      <h3 className="section__subtitle">Laufende Kosten pro Kilometer</h3>
      <Metrics
        items={[
          {
            label: 'Zusammen',
            value: formatCentsPerKm((fuelCentsPerKm ?? 0) + serviceCentsPerKm + fixedCentsPerKm),
            note: fuelCentsPerKm === null && 'ohne Kraftstoff',
          },
          { label: 'Kraftstoff', value: formatCentsPerKm(fuelCentsPerKm) },
          { label: 'Wartung', value: formatCentsPerKm(serviceCentsPerKm) },
          { label: 'Fixkosten', value: formatCentsPerKm(fixedCentsPerKm) },
        ]}
      />
      <p className="muted">
        Wartung und Fixkosten auf {formatNumber(distanceKm)} km vom {formatDate(from)} bis {formatDate(to)}, Kraftstoff nach dem Tankbuch. Ohne Umbauteile und Wertverlust.
      </p>
    </>
  );
}
