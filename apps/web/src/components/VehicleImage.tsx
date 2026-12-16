import { fileUrl } from '../lib/api';
import type { Vehicle } from '../lib/types';
import { VehicleSilhouette } from './VehicleSilhouette';

interface VehicleImageProps {
  vehicle: Pick<Vehicle, 'coverFileId' | 'sideViewFileId'>;
  alt: string;
  lazy?: boolean;
}

/** Shows the owner's 2D side view, else the cover photo, else the default silhouette. */
export function VehicleImage({ vehicle, alt, lazy }: VehicleImageProps) {
  if (vehicle.sideViewFileId) {
    return <img className="vehicle-image--sideview" src={fileUrl(vehicle.sideViewFileId)} alt={alt} loading={lazy ? 'lazy' : undefined} />;
  }
  if (vehicle.coverFileId) {
    return <img src={fileUrl(vehicle.coverFileId)} alt={alt} loading={lazy ? 'lazy' : undefined} />;
  }
  return <VehicleSilhouette />;
}
