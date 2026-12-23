import { fileUrl } from '../lib/api';
import type { Vehicle } from '../lib/types';
import { paintColor } from '../lib/paint';
import { VehicleSilhouette } from './VehicleSilhouette';

/** Shared by the card in the garage and the vehicle page, so that the picture moves from one to the other. */
export const VEHICLE_IMAGE_TRANSITION = 'vehicle-image';

interface VehicleImageProps {
  vehicle: Pick<Vehicle, 'coverFileId' | 'sideViewFileId' | 'colorName'>;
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
  return <VehicleSilhouette color={paintColor(vehicle.colorName)} animate={false} />;
}
