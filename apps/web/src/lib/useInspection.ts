import { useQuery } from '@tanstack/react-query';
import { nextInspection } from './plate';
import { queries } from './queries';

/** The day until which a vehicle has to be inspected; it decides the colour of the seal on its plate. */
export function useInspection(vehicleId: string): string | undefined {
  const { data } = useQuery(queries.reminders());
  return data && nextInspection(data, vehicleId);
}
