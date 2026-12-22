import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { CostOverview } from '../components/maintenance/CostOverview';
import { ExpiringDocumentList } from '../components/documents/ExpiringDocumentList';
import { ReminderList } from '../components/maintenance/ReminderList';
import { ServiceEntryForm } from '../components/maintenance/ServiceEntryForm';
import { ServiceList } from '../components/maintenance/ServiceList';
import { PageHeader } from '../components/PageHeader';
import { Section } from '../components/Section';
import { SheetButton } from '../components/Sheet';
import { api } from '../lib/api';
import { queries } from '../lib/queries';

export function ServicePage() {
  const vehicles = useQuery(queries.vehicles());
  const reminders = useQuery(queries.reminders());
  const documents = useQuery(queries.expiringDocuments());
  const service = useQuery(queries.service(20));
  const costs = useQuery(queries.costs());

  const urgent = reminders.data?.filter((r) => r.due.status === 'overdue' || r.due.status === 'soon') ?? [];
  const upcoming = reminders.data?.filter((r) => r.due.status !== 'overdue' && r.due.status !== 'soon') ?? [];
  const urgentDocs = documents.data?.filter((d) => d.due.status === 'overdue' || d.due.status === 'soon') ?? [];
  const laterDocs = documents.data?.filter((d) => d.due.status !== 'overdue' && d.due.status !== 'soon') ?? [];
  const attention = urgent.length + urgentDocs.length;
  const hasVehicles = (vehicles.data?.length ?? 0) > 0;

  return (
    <div className="page">
      <PageHeader
        title="Wartung & Kosten"
        description={
          attention > 0
            ? `${attention} ${attention === 1 ? 'Termin braucht' : 'Termine brauchen'} Aufmerksamkeit.`
            : 'Erinnerungen, Wartungshistorie und Kosten aller Fahrzeuge.'
        }
        add={
          vehicles.data && hasVehicles ? (
            <SheetButton label="Wartung eintragen" primary>
              <ServiceEntryForm vehicles={vehicles.data} onSubmit={(vehicleId, input) => api.createService(vehicleId, input)} />
            </SheetButton>
          ) : undefined
        }
      />
      {vehicles.data && !hasVehicles && (
        <EmptyState
          title="Noch keine Fahrzeuge"
          action={
            <Link to="/vehicles/new" className="btn btn--primary">
              Fahrzeug hinzufügen
            </Link>
          }
        >
          Wartungen und Erinnerungen gehören zu einem Fahrzeug. Lege zuerst ein Fahrzeug an.
        </EmptyState>
      )}

      {hasVehicles && (
        <>
          <Section title="Fällig" query={reminders}>
            {documents.error && <ErrorNotice error={documents.error} onRetry={documents.refetch} />}
            {reminders.data && attention === 0 && (
              <p className="muted">
                {reminders.data.length === 0 && (documents.data?.length ?? 0) === 0
                  ? 'Noch keine Erinnerungen. Lege sie auf der Seite eines Fahrzeugs an.'
                  : 'Alles im Plan. Nichts ist in den nächsten 30 Tagen oder 1.000 km fällig.'}
              </p>
            )}
            {urgent.length > 0 && <ReminderList reminders={urgent} showVehicle />}
            {urgentDocs.length > 0 && <ExpiringDocumentList documents={urgentDocs} />}
            {upcoming.length > 0 && (
              <details className="disclosure">
                <summary>Weitere Erinnerungen ({upcoming.length})</summary>
                <ReminderList reminders={upcoming} showVehicle />
              </details>
            )}
            {laterDocs.length > 0 && (
              <details className="disclosure">
                <summary>Weitere Dokumente mit Ablaufdatum ({laterDocs.length})</summary>
                <ExpiringDocumentList documents={laterDocs} />
              </details>
            )}
          </Section>

          <div className="service-layout">
            <Section title="Letzte Wartungen" query={service}>
              {service.data?.length === 0 && <p className="muted">Noch keine Einträge.</p>}
              {service.data && service.data.length > 0 && <ServiceList entries={service.data} showVehicle />}
            </Section>
            <Section title="Kosten" query={costs}>
              {costs.data && <CostOverview costs={costs.data} />}
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
