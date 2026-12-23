import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { formatCentsPerKm, formatConsumption, formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import { submitEntry } from '../../lib/outbox';
import { queries } from '../../lib/queries';
import type { FuelStats } from '../../lib/types';
import { useAction } from '../../lib/useAction';
import { FuelEntryForm } from '../fuel/FuelEntryForm';
import { FuelList } from '../fuel/FuelList';
import { EmptyNote } from '../EmptyState';
import { type Metric, Metrics } from '../Metrics';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

const fuelMetrics = (stats: FuelStats): Metric[] => [
  { label: 'Durchschnitt', value: formatConsumption(stats.avgLitresPer100Km), note: `auf ${formatNumber(stats.distanceKm)} km` },
  { label: 'Kosten pro km', value: formatCentsPerKm(stats.centsPerKm), note: `Ø ${formatPricePerLitre(stats.avgCentsPerLitre)}` },
  { label: 'Ausgegeben', value: formatEuro(stats.totalCents), note: `für ${formatLitres(stats.totalVolumeMl)}` },
];

/** Service tab: fuel log with the consumption between full fills. */
export function VehicleFuel({ vehicleId }: { vehicleId: string }) {
  const log = useQuery(queries.vehicleFuel(vehicleId));
  const { busy, error, run } = useAction();
  const entries = log.data?.entries ?? [];

  return (
    <Section
      title="Tankbuch"
      query={log}
      error={error}
      actions={
        <SheetButton label="Tankfüllung eintragen">
          <FuelEntryForm onSubmit={(input) => submitEntry(vehicleId, { kind: 'fuel', input })} />
        </SheetButton>
      }
    >
      {log.data && entries.length === 0 && (
        <EmptyNote icon="fuel">Noch keine Tankfüllungen. Der Verbrauch wird zwischen zwei vollen Tankfüllungen berechnet.</EmptyNote>
      )}
      {log.data && entries.length > 0 && (
        <>
          <Metrics items={fuelMetrics(log.data.stats)} />
          {log.data.stats.avgLitresPer100Km === null && (
            <p className="muted">Für den Verbrauch braucht es mindestens zwei volle Tankfüllungen.</p>
          )}
          <FuelList entries={entries} intervals={log.data.stats.intervals} busy={busy} onDelete={(e) => void run(() => api.deleteFuel(e.id))} />
        </>
      )}
    </Section>
  );
}
