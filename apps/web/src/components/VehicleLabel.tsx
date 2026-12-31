import type { VehicleTag } from '@virage/shared';
import { useInspection } from '../lib/useInspection';
import { LicensePlate } from './LicensePlate';

/** Names a vehicle where entries of all of them come together: by its plate, or by its name if it has none. */
export function VehicleLabel({ entry }: { entry: Partial<VehicleTag> & { vehicleId: string } }) {
  const inspection = useInspection(entry.vehicleId);
  if (!entry.vehiclePlate) return entry.vehicleLabel;
  return (
    <>
      <LicensePlate plate={entry.vehiclePlate} inspection={inspection} small />
      <span className="visually-hidden">, {entry.vehicleLabel}</span>
    </>
  );
}
