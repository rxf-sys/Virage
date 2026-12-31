import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { CostSection } from '../components/charts/CostSection';
import { PendingChart } from '../components/charts/PendingChart';
import { EmptyNote, EmptyState } from '../components/EmptyState';
import { CostsByVehicle } from '../components/maintenance/CostsByVehicle';
import { CostTotals } from '../components/maintenance/CostTotals';
import { ServiceEntryForm } from '../components/maintenance/ServiceEntryForm';
import { ServiceList } from '../components/maintenance/ServiceList';
import { PageHeader } from '../components/PageHeader';
import { QueryError } from '../components/QueryError';
import { Section } from '../components/Section';
import { SheetButton } from '../components/Sheet';
import { submitEntry } from '../lib/outbox';
import { queries } from '../lib/queries';

export function CostsPage() {
  const vehicles = useQuery(queries.vehicles());
  const costs = useQuery(queries.costs());
  const service = useQuery(queries.service(20));
  const hasVehicles = (vehicles.data?.length ?? 0) > 0;

  return (
    <div className="page">
      <PageHeader
        title="Kosten"
        description={!hasVehicles && 'Was deine Fahrzeuge kosten, nach Art und Zeitraum.'}
        add={
          vehicles.data && hasVehicles ? (
            <SheetButton label="Wartung eintragen" primary>
              <ServiceEntryForm vehicles={vehicles.data} onSubmit={(vehicleId, input) => submitEntry(vehicleId, { kind: 'service', input })} />
            </SheetButton>
          ) : undefined
        }
      />
      <QueryError query={vehicles} />
      {vehicles.data && !hasVehicles && (
        <EmptyState
          icon="car"
          title="Noch keine Fahrzeuge"
          action={
            <Link to="/vehicles/new" className="btn btn--primary">
              Fahrzeug hinzufügen
            </Link>
          }
        >
          Kosten gehören zu einem Fahrzeug. Lege zuerst ein Fahrzeug an.
        </EmptyState>
      )}
      {hasVehicles && (
        <>
          {costs.data ? <CostSection title="Alle Fahrzeuge" costs={costs.data} /> : <PendingChart title="Alle Fahrzeuge" query={costs} />}
          {costs.data && costs.data.totalCents > 0 && (
            <>
              <CostsByVehicle costs={costs.data} />
              <Section title="Insgesamt">
                <CostTotals costs={costs.data} />
              </Section>
            </>
          )}
          <Section title="Letzte Wartungen" query={service}>
            {service.data?.length === 0 && <EmptyNote icon="service">Noch keine Wartungen eingetragen.</EmptyNote>}
            {service.data && service.data.length > 0 && <ServiceList entries={service.data} showVehicle />}
          </Section>
        </>
      )}
    </div>
  );
}
