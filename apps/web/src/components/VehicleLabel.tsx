import type { VehicleTag } from '@virage/shared';
import { useInspection } from '../lib/useInspection';
import { LicensePlate } from './LicensePlate';

interface VehicleLabelProps {
  entry: Partial<VehicleTag> & { vehicleId: string };
  /** Also shows the name next to the plate, where there is room for both. */
  named?: boolean;
}

/** Names a vehicle where entries of all of them come together: by its plate, or by its name if it has none. */
export function VehicleLabel({ entry, named = false }: VehicleLabelProps) {
  const inspection = useInspection(entry.vehicleId);
  if (!entry.vehiclePlate) return entry.vehicleLabel;
  const plate = <LicensePlate plate={entry.vehiclePlate} inspection={inspection} small />;
  if (named) {
    return (
      <>
        <span className="plate-column">{plate} </span>
        {entry.vehicleLabel}
      </>
    );
  }
  return (
    <>
      {plate}
      <span className="visually-hidden">, {entry.vehicleLabel}</span>
    </>
  );
}
