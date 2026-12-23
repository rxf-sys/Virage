import { photoSources } from '../lib/images';
import type { Vehicle } from '../lib/types';
import { paintColor } from '../lib/paint';
import { VehicleSilhouette } from './VehicleSilhouette';

/** Shared by the card in the garage and the vehicle page, so that the picture moves from one to the other. */
export const VEHICLE_IMAGE_TRANSITION = 'vehicle-image';

interface VehicleImageProps {
  vehicle: Pick<Vehicle, 'coverFileId' | 'sideViewFileId' | 'colorName'>;
  alt: string;
  /** Width of the picture on the page, as in the attribute of <img>. */
  sizes: string;
  lazy?: boolean;
}

/** Shows the owner's 2D side view, else the cover photo, else the default silhouette. */
export function VehicleImage({ vehicle, alt, sizes, lazy }: VehicleImageProps) {
  if (vehicle.sideViewFileId) {
    return <img className="vehicle-image--sideview" {...photoSources(vehicle.sideViewFileId, sizes)} alt={alt} loading={lazy ? 'lazy' : undefined} />;
  }
  if (vehicle.coverFileId) {
    return <img {...photoSources(vehicle.coverFileId, sizes)} alt={alt} loading={lazy ? 'lazy' : undefined} />;
  }
  return <VehicleSilhouette color={paintColor(vehicle.colorName)} animate={false} />;
}
