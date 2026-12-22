import { useQuery } from '@tanstack/react-query';
import { queries } from '../../lib/queries';
import { CostOverview } from '../maintenance/CostOverview';
import { Section } from '../Section';

export function VehicleCosts({ vehicleId }: { vehicleId: string }) {
  const costs = useQuery(queries.vehicleCosts(vehicleId));
  return (
    <Section title="Kosten" query={costs}>
      {costs.data && <CostOverview costs={costs.data} />}
    </Section>
  );
}
