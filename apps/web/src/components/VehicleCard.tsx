import { Link, useViewTransitionState } from 'react-router';
import { formatDate, formatNumber, kwToPs, vehicleTitle } from '../lib/format';
import type { Vehicle } from '../lib/types';
import { Metrics } from './Metrics';
import { PaintDot } from './PaintDot';
import { VEHICLE_IMAGE_TRANSITION, VehicleImage } from './VehicleImage';

export function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const subtitle = [
    vehicle.engineCode,
    vehicle.firstRegistration && `EZ ${formatDate(vehicle.firstRegistration)}`,
    vehicle.licensePlate,
  ]
    .filter(Boolean)
    .join(' · ');

  const path = `/vehicles/${vehicle.id}`;
  const opening = useViewTransitionState(path);

  return (
    <Link to={path} className="vehicle-card">
      <div className="vehicle-card__media" style={{ viewTransitionName: opening ? VEHICLE_IMAGE_TRANSITION : undefined }}>
        <VehicleImage vehicle={vehicle} alt="" sizes="(max-width: 820px) 100vw, 580px" lazy />
      </div>
      <div className="vehicle-card__body">
        <div>
          <h2 className="vehicle-card__title">
            <PaintDot colorName={vehicle.colorName} />
            <span className="vehicle-card__name">{vehicleTitle(vehicle)}</span>
          </h2>
          {subtitle && <p className="vehicle-card__subtitle">{subtitle}</p>}
        </div>
        <Metrics
          items={[
            { label: 'Leistung', value: vehicle.powerKw ? `${kwToPs(vehicle.powerKw)} PS` : '–' },
            { label: 'Kilometer', value: vehicle.mileageKm !== null ? formatNumber(vehicle.mileageKm) : '–' },
          ]}
        />
      </div>
    </Link>
  );
}
