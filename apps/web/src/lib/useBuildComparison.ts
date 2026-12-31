import { useQuery } from '@tanstack/react-query';
import { type BuildComparison, compareBuilds } from './performance';
import { queries } from './queries';

/** What the last build of a vehicle has brought; null as long as there are no times to compare. */
export function useBuildComparison(vehicleId: string): BuildComparison | null {
  const performance = useQuery(queries.vehiclePerformance(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  return performance.data && versions.data ? compareBuilds(performance.data, versions.data) : null;
}
