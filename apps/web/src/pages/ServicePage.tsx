import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { EmptyNote, EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { Icon } from '../components/Icon';
import { CostOverview } from '../components/maintenance/CostOverview';
import { ExpiringDocumentList } from '../components/documents/ExpiringDocumentList';
import { ReminderList } from '../components/maintenance/ReminderList';
import { ServiceEntryForm } from '../components/maintenance/ServiceEntryForm';
import { ServiceList } from '../components/maintenance/ServiceList';
import { PageHeader } from '../components/PageHeader';
import { Section } from '../components/Section';
import { SheetButton } from '../components/Sheet';
import { api } from '../lib/api';
import { needsAttention } from '../lib/maintenance';
import { queries } from '../lib/queries';

export function ServicePage() {
  const vehicles = useQuery(queries.vehicles());
  const reminders = useQuery(queries.reminders());
  const documents = useQuery(queries.expiringDocuments());
  const service = useQuery(queries.service(20));
  const costs = useQuery(queries.costs());

  const urgent = reminders.data?.filter(needsAttention) ?? [];
  const upcoming = reminders.data?.filter((r) => !needsAttention(r)) ?? [];
  const urgentDocs = documents.data?.filter(needsAttention) ?? [];
  const laterDocs = documents.data?.filter((d) => !needsAttention(d)) ?? [];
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
          icon="car"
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
          <Section
            title="Fällig"
            query={reminders}
            actions={
              <Link to="/notifications" className="btn btn--icon" aria-label="Benachrichtigungen">
                <Icon name="reminder" />
              </Link>
            }
          >
            {documents.error && <ErrorNotice error={documents.error} onRetry={documents.refetch} />}
            {reminders.data && attention === 0 && (
              <EmptyNote icon="reminder">
                {reminders.data.length === 0 && (documents.data?.length ?? 0) === 0
                  ? 'Noch keine Erinnerungen. Lege sie auf der Seite eines Fahrzeugs an.'
                  : 'Alles im Plan. Nichts ist in den nächsten 30 Tagen oder 1.000 km fällig.'}
              </EmptyNote>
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
              {service.data?.length === 0 && <EmptyNote icon="service">Noch keine Einträge.</EmptyNote>}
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
