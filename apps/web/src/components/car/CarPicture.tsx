import type { CSSProperties } from 'react';
import { carSize } from '../../lib/bodies';
import { photoSources } from '../../lib/images';
import type { Vehicle } from '../../lib/types';
import { CarDrawing } from './CarDrawing';

/** Shared by the garage and the vehicle page, so that the car drives from one to the other. */
const TRANSITION = 'vehicle-image';

interface CarPictureProps {
  vehicle: Vehicle;
  /** Pixels per millimetre. Where there is less room, the car gets smaller. */
  scale: number;
  /** Whether it takes part in the current change of the page. */
  moves?: boolean;
}

/** A car standing on the lower edge, as long as it is to scale: the side view of the owner, else the drawing of its body. */
export function CarPicture({ vehicle, scale, moves = true }: CarPictureProps) {
  const { length, height } = carSize(vehicle);
  const width = Math.round(length * scale);
  const style: CSSProperties = { width, aspectRatio: `${length} / ${height}`, viewTransitionName: moves ? TRANSITION : undefined };
  if (!vehicle.sideViewFileId) return <CarDrawing vehicle={vehicle} style={style} />;
  // The name of the car is next to it, so its picture has nothing to add for those who do not see it.
  return <img className="car" {...photoSources(vehicle.sideViewFileId, `${width}px`)} alt="" style={style} />;
}
