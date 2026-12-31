import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { masterData } from '../../lib/facts';
import { paintColor } from '../../lib/paint';
import { queries } from '../../lib/queries';
import type { StoredFile, Vehicle } from '../../lib/types';
import { useBuildComparison } from '../../lib/useBuildComparison';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { ActionLabel } from '../ActionLabel';
import { BuildSection } from '../charts/BuildSection';
import { CostSection } from '../charts/CostSection';
import { FuelSection } from '../charts/FuelSection';
import { PendingChart } from '../charts/PendingChart';
import { ValueSection } from '../charts/ValueSection';
import { EmptyNote } from '../EmptyState';
import { Vehicle3D } from '../garage3d/Vehicle3D';
import { OdometerLine } from '../odometer/OdometerLine';
import { PaintDot } from '../PaintDot';
import { ProjectList } from '../projects/ProjectList';
import { Section } from '../Section';
import { SegmentedControl } from '../SegmentedControl';
import { VehiclePhotos } from './VehiclePhotos';

interface VehicleOverviewProps {
  vehicle: Vehicle;
  files: StoredFile[];
  onEnterMileage: () => void;
}

/** Overview tab: the car on its odometer, then what it costs, burns, is worth and can do. */
export function VehicleOverview({ vehicle: v, files, onEnterMileage }: VehicleOverviewProps) {
  const compact = useCompactLayout();
  const ofKind = (kind: StoredFile['kind']) => files.filter((f) => f.kind === kind);

  return (
    <>
      <OdometerLine vehicle={v} documents={ofKind('document')} onEnterMileage={onEnterMileage} />
      {compact ? <CompactFigures vehicle={v} /> : <Figures vehicle={v} />}
      <Vehicle3D vehicleId={v.id} models={ofKind('model')} paint={paintColor(v.colorName)} folded={compact} />
      <VehiclePhotos vehicleId={v.id} photos={ofKind('photo')} coverFileId={v.coverFileId} folded={compact} />
    </>
  );
}

function Figures({ vehicle: v }: { vehicle: Vehicle }) {
  const comparison = useBuildComparison(v.id);
  const projects = useQuery(queries.vehicleProjects(v.id));
  const hasProjects = projects.data !== undefined && projects.data.length > 0;
  // Without times to compare, the projects tell what was built.
  const ownProjects = comparison !== null && hasProjects;

  return (
    <div className="columns">
      <Costs vehicleId={v.id} />
      {comparison ? (
        <BuildSection comparison={comparison} />
      ) : (
        <Section
          title="Umbau"
          query={projects}
          actions={
            projects.data?.length === 0 && (
              <Link to={`/projects/new?vehicle=${encodeURIComponent(v.id)}`} className="btn btn--small">
                <ActionLabel>Neues Projekt</ActionLabel>
              </Link>
            )
          }
        >
          {hasProjects && <ProjectList projects={projects.data} limit={4} />}
          {projects.data?.length === 0 && (
            <EmptyNote icon="projects">Noch Serie. Sobald du ein Teil einträgst, erscheint es auf der Linie oben und in den Kosten.</EmptyNote>
          )}
        </Section>
      )}
      <Fuel vehicleId={v.id} />
      <Value vehicleId={v.id} />
      {ownProjects && (
        <Section title="Projekte">
          <ProjectList projects={projects.data} limit={5} />
        </Section>
      )}
      <div className={ownProjects ? undefined : 'columns__all'}>
        <MasterData vehicle={v} />
      </div>
    </div>
  );
}

const FIGURES = [
  ['costs', 'Kosten'],
  ['fuel', 'Verbrauch'],
  ['value', 'Wert'],
] as const;

/** One chart at a time, so that the page stays short. */
function CompactFigures({ vehicle: v }: { vehicle: Vehicle }) {
  const [figure, setFigure] = useState<(typeof FIGURES)[number][0]>('costs');
  return (
    <>
      <div className="figure">
        <SegmentedControl kind="radio" label="Auswertung" options={FIGURES} value={figure} onChange={setFigure} wide />
        {figure === 'costs' && <Costs vehicleId={v.id} />}
        {figure === 'fuel' && <Fuel vehicleId={v.id} />}
        {figure === 'value' && <Value vehicleId={v.id} />}
      </div>
      <MasterData vehicle={v} folded />
    </>
  );
}

function Costs({ vehicleId }: { vehicleId: string }) {
  const costs = useQuery(queries.vehicleCosts(vehicleId));
  return costs.data ? <CostSection title="Kosten" costs={costs.data} /> : <PendingChart title="Kosten" query={costs} />;
}

function Fuel({ vehicleId }: { vehicleId: string }) {
  const fuel = useQuery(queries.vehicleFuel(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  if (!fuel.data) return <PendingChart title="Verbrauch" query={fuel} />;
  return <FuelSection log={fuel.data} versions={versions.data ?? []} />;
}

function Value({ vehicleId }: { vehicleId: string }) {
  const value = useQuery(queries.vehicleValue(vehicleId));
  return value.data ? <ValueSection value={value.data} /> : <PendingChart title="Wert" query={value} />;
}

function MasterData({ vehicle: v, folded }: { vehicle: Vehicle; folded?: boolean }) {
  return (
    <Section title="Stammdaten" folded={folded}>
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
  );
}
