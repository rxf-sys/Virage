import { Link } from 'react-router';
import { fileUrl } from '../lib/api';
import { formatDate, formatNumber, kwToPs, vehicleTitle } from '../lib/format';
import type { Vehicle } from '../lib/types';
import { VehicleSilhouette } from './VehicleSilhouette';

export function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const subtitle = [
    vehicle.engineCode,
    vehicle.firstRegistration && `EZ ${formatDate(vehicle.firstRegistration)}`,
    vehicle.licensePlate,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link to={`/vehicles/${vehicle.id}`} className="card card--link vehicle-card">
      <div className="vehicle-card__media">
        {vehicle.coverFileId ? (
          <img src={fileUrl(vehicle.coverFileId)} alt="" loading="lazy" />
        ) : (
          <VehicleSilhouette />
        )}
      </div>
      <div className="vehicle-card__body">
        <div>
          <h2 className="vehicle-card__title">{vehicleTitle(vehicle)}</h2>
          {subtitle && <p className="vehicle-card__subtitle">{subtitle}</p>}
        </div>
        <dl className="stats">
          <div>
            <dt>Leistung</dt>
            <dd>{vehicle.powerKw ? `${kwToPs(vehicle.powerKw)} PS` : '–'}</dd>
          </div>
          <div>
            <dt>Kilometer</dt>
            <dd>{vehicle.mileageKm !== null ? formatNumber(vehicle.mileageKm) : '–'}</dd>
          </div>
        </dl>
      </div>
    </Link>
  );
}
