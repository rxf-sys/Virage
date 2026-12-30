import { useQuery } from '@tanstack/react-query';
import { masterData } from '../../lib/facts';
import { formatNumber, kwToPs, vehicleTitle } from '../../lib/format';
import { formatConsumption } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import { paintColor } from '../../lib/paint';
import { queries } from '../../lib/queries';
import type { StoredFile, Vehicle } from '../../lib/types';
import { Vehicle3D } from '../garage3d/Vehicle3D';
import { type Metric, Metrics } from '../Metrics';
import { PaintDot } from '../PaintDot';
import { Section } from '../Section';
import { VEHICLE_IMAGE_TRANSITION, VehicleImage } from '../VehicleImage';
import { VehicleDue } from './VehicleDue';
import { VehiclePhotos } from './VehiclePhotos';

/** Overview tab: the car, its key figures and what is due. */
export function VehicleOverview({ vehicle: v, files }: { vehicle: Vehicle; files: StoredFile[] }) {
  const value = useQuery(queries.vehicleValue(v.id));
  const fuel = useQuery(queries.vehicleFuel(v.id));
  const consumption = fuel.data?.stats.avgLitresPer100Km ?? null;
  const ofKind = (kind: StoredFile['kind']) => files.filter((f) => f.kind === kind);

  const metrics: Metric[] = [
    { label: 'Leistung', value: v.powerKw ? `${kwToPs(v.powerKw)} PS` : '–', note: v.powerKw && `${v.powerKw} kW` },
    { label: 'Kilometerstand', value: v.mileageKm !== null ? `${formatNumber(v.mileageKm)} km` : '–' },
    { label: 'Investiert', value: value.data ? formatEuro(value.data.invested.totalCents) : '–' },
    { label: 'Verbrauch', value: formatConsumption(consumption) },
  ];

  return (
    <>
      <div className="vehicle-layout">
        <section className={`card vehicle-hero${v.sideViewFileId ? ' vehicle-hero--sideview' : ''}`} aria-label="Fahrzeugbild" style={{ viewTransitionName: VEHICLE_IMAGE_TRANSITION }}>
          <VehicleImage vehicle={v} sizes="(max-width: 1160px) 100vw, 800px" alt={v.sideViewFileId ? `2D-Ansicht ${vehicleTitle(v)}` : `Titelbild ${vehicleTitle(v)}`} />
        </section>
        <div className="vehicle-layout__side">
          <Section title="Kennzahlen">
            <Metrics items={metrics} />
          </Section>
          <VehicleDue vehicleId={v.id} vehicleLabel={vehicleTitle(v)} documents={ofKind('document')} />
        </div>
      </div>
      <Section title="Stammdaten">
        <dl className="facts">
          {masterData(v).map(([label, text]) => (
            <div key={label} className="facts__row">
              <dt>{label}</dt>
              <dd>
                {label === 'Farbe' && <PaintDot colorName={v.colorName} />}
                {text}
              </dd>
            </div>
          ))}
        </dl>
        {v.notes && <p className="facts__notes">{v.notes}</p>}
      </Section>
      <Vehicle3D vehicleId={v.id} models={ofKind('model')} paint={paintColor(v.colorName)} />
      <VehiclePhotos vehicleId={v.id} photos={ofKind('photo')} coverFileId={v.coverFileId} />
    </>
  );
}
