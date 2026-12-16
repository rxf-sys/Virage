import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { CostOverview } from '../components/maintenance/CostOverview';
import { ExpiringDocumentList } from '../components/documents/ExpiringDocumentList';
import { ReminderList } from '../components/maintenance/ReminderList';
import { ServiceEntryForm } from '../components/maintenance/ServiceEntryForm';
import { ServiceList } from '../components/maintenance/ServiceList';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { useAsync } from '../lib/useAsync';

export function ServicePage() {
  const vehicles = useAsync(() => api.listVehicles(), []);
  const reminders = useAsync(() => api.listReminders(), []);
  const documents = useAsync(() => api.listExpiringDocuments(), []);
  const service = useAsync(() => api.listService(20), []);
  const costs = useAsync(() => api.costs(), []);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  const urgent = reminders.data?.filter((r) => r.due.status === 'overdue' || r.due.status === 'soon') ?? [];
  const upcoming = reminders.data?.filter((r) => r.due.status !== 'overdue' && r.due.status !== 'soon') ?? [];
  const urgentDocs = documents.data?.filter((d) => d.due.status === 'overdue' || d.due.status === 'soon') ?? [];
  const laterDocs = documents.data?.filter((d) => d.due.status !== 'overdue' && d.due.status !== 'soon') ?? [];
  const attention = urgent.length + urgentDocs.length;
  const hasVehicles = (vehicles.data?.length ?? 0) > 0;

  async function addEntry(vehicleId: string | undefined, input: Parameters<typeof api.createService>[1]) {
    if (!vehicleId) return false;
    setBusy(true);
    setActionError(undefined);
    try {
      await api.createService(vehicleId, input);
      reminders.reload();
      service.reload();
      costs.reload();
      setOpen(false);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Pflege"
        title="Wartung & Kosten"
        description={
          attention > 0
            ? `${attention} ${attention === 1 ? 'Termin braucht' : 'Termine brauchen'} Aufmerksamkeit.`
            : 'Erinnerungen, Wartungshistorie und Kosten aller Fahrzeuge.'
        }
        actions={
          hasVehicles ? (
            <button type="button" className="btn btn--primary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              Wartung eintragen
            </button>
          ) : undefined
        }
      />
      {actionError && <ErrorNotice error={actionError} />}
      <AnimatePresence initial={false}>
        {open && vehicles.data && (
          <motion.section
            className="card section collapsible"
            aria-label="Wartung eintragen"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <ServiceEntryForm vehicles={vehicles.data} busy={busy} onSubmit={addEntry} />
          </motion.section>
        )}
      </AnimatePresence>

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
          <section className="card section" aria-labelledby="due-heading">
            <div className="section__header">
              <h2 id="due-heading">Fällig</h2>
            </div>
            {reminders.error && <ErrorNotice error={reminders.error} onRetry={reminders.reload} />}
            {documents.error && <ErrorNotice error={documents.error} onRetry={documents.reload} />}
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
          </section>

          <div className="service-layout">
            <section className="card section" aria-labelledby="recent-heading">
              <div className="section__header">
                <h2 id="recent-heading">Letzte Wartungen</h2>
              </div>
              {service.error && <ErrorNotice error={service.error} onRetry={service.reload} />}
              {service.data?.length === 0 && <p className="muted">Noch keine Einträge.</p>}
              {service.data && service.data.length > 0 && <ServiceList entries={service.data} showVehicle />}
            </section>
            <section className="card section" aria-labelledby="all-costs-heading">
              <div className="section__header">
                <h2 id="all-costs-heading">Kosten</h2>
              </div>
              {costs.error && <ErrorNotice error={costs.error} onRetry={costs.reload} />}
              {costs.data && <CostOverview costs={costs.data} />}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
