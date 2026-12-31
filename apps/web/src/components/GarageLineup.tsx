import type { CSSProperties } from 'react';
import { Link, useViewTransitionState } from 'react-router';
import { carSize } from '../lib/bodies';
import { formatNumber, kwToPs, vehicleName } from '../lib/format';
import { arrange } from '../lib/lineup';
import type { Vehicle } from '../lib/types';
import { useElementWidth } from '../lib/useElementWidth';
import { useInspection } from '../lib/useInspection';
import { useCompactLayout } from '../lib/useMediaQuery';
import { CarPicture } from './car/CarPicture';
import { LicensePlate } from './LicensePlate';

/** Sand above the highest car of a row. */
const HEADROOM = 44;
const COMPACT_HEADROOM = 14;

function Slot({ vehicle, scale }: { vehicle: Vehicle; scale: number }) {
  const path = `/vehicles/${vehicle.id}`;
  const opening = useViewTransitionState(path);
  const inspection = useInspection(vehicle.id);
  const facts = [vehicle.mileageKm !== null && `${formatNumber(vehicle.mileageKm)} km`, vehicle.powerKw !== null && `${kwToPs(vehicle.powerKw)} PS`];
  return (
    <li className="lineup__slot">
      <CarPicture vehicle={vehicle} scale={scale} moves={opening} />
      {vehicle.licensePlate && <LicensePlate plate={vehicle.licensePlate} inspection={inspection} />}
      <div className="lineup__text">
        <h2>
          <Link to={path}>{vehicleName(vehicle)}</Link>
        </h2>
        <p>{facts.filter(Boolean).join(', ')}</p>
      </div>
    </li>
  );
}

/** All vehicles side by side and to one scale. On phones they stand in a row that scrolls. */
export function GarageLineup({ vehicles }: { vehicles: Vehicle[] }) {
  const compact = useCompactLayout();
  const [ref, width] = useElementWidth<HTMLElement>();
  const { perRow, scale } = arrange(vehicles.map((vehicle) => carSize(vehicle).length), width, compact);
  const column = (px: number) => (compact ? `${px}px` : `minmax(0, ${px}px)`);
  const rows = Array.from({ length: Math.ceil(vehicles.length / perRow) }, (_, row) => vehicles.slice(row * perRow, (row + 1) * perRow));

  return (
    <section ref={ref} className="lineup" aria-label="Fahrzeuge">
      {rows.map((row) => {
        const sizes = row.map(carSize);
        const ground = Math.round(Math.max(...sizes.map(({ height }) => height)) * scale) + (compact ? COMPACT_HEADROOM : HEADROOM);
        const style = {
          '--ground': `${ground}px`,
          // Where the row does not scroll, the cars give way until a new width of the page is measured.
          gridTemplateColumns: sizes.map(({ length }) => column(Math.round(length * scale))).join(' '),
        } as CSSProperties;
        return (
          <ul key={row[0]!.id} className={`sand lineup__row${row.length < perRow ? ' lineup__row--rest' : ''}`} style={style}>
            {row.map((vehicle) => (
              <Slot key={vehicle.id} vehicle={vehicle} scale={scale} />
            ))}
          </ul>
        );
      })}
    </section>
  );
}
