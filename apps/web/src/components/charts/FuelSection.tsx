import { useState } from 'react';
import { formatConsumption } from '../../lib/fuel';
import { beforeAndAfter, formatMeasure, FUEL_MEASURES, type FuelMeasure, type FuelPoint, fuelPoints, meanOf } from '../../lib/fuelTrend';
import type { FuelLog, VersionSummary } from '../../lib/types';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SegmentedControl } from '../SegmentedControl';
import { ChartOrTable } from './ChartOrTable';
import { FuelChart, FuelTable } from './FuelChart';

const MEASURES = (Object.keys(FUEL_MEASURES) as FuelMeasure[]).map((measure) => [measure, FUEL_MEASURES[measure].label] as const);

/** What the car burns, and what the last build did to that. */
export function FuelSection({ log, versions }: { log: FuelLog; versions: VersionSummary[] }) {
  const [measure, setMeasure] = useState<FuelMeasure>('consumption');
  const points = fuelPoints(log);
  if (points.length === 0) {
    return (
      <Section title="Verbrauch">
        <EmptyNote icon="fuel">
          {log.entries.length === 0
            ? 'Noch keine Tankfüllungen. Der Verbrauch wird zwischen zwei vollen Tankfüllungen berechnet.'
            : 'Für den Verbrauch braucht es mindestens zwei volle Tankfüllungen.'}
        </EmptyNote>
      </Section>
    );
  }
  return (
    <Section
      title="Verbrauch"
      lead={<FuelLead average={formatConsumption(log.stats.avgLitresPer100Km)} points={points} versions={versions} />}
      actions={<SegmentedControl kind="radio" label="Messgröße" options={MEASURES} value={measure} onChange={setMeasure} />}
    >
      <ChartOrTable chart={<FuelChart points={points} versions={versions} measure={measure} />} table={<FuelTable points={points} measure={measure} />} />
    </Section>
  );
}

function FuelLead({ average, points, versions }: { average: string; points: FuelPoint[]; versions: VersionSummary[] }) {
  const split = beforeAndAfter(points, versions);
  if (!split) {
    return (
      <>
        Im Schnitt <strong>{average}</strong> über {points.length} {points.length === 1 ? 'Tankfüllung' : 'Tankfüllungen'}.
      </>
    );
  }
  const { label } = split.after;
  const [before, after] = [split.before, split.after].map((phase) => formatMeasure(meanOf(phase.points, 'consumption'), 'consumption'));
  return (
    <>
      Im Schnitt {average}. <strong>{before === after ? `Daran hat ${label} nichts geändert.` : `Seit ${label} sind es ${after} statt ${before}.`}</strong>
    </>
  );
}
