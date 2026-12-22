import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import type { StoredFile } from '../../lib/types';
import { ErrorNotice } from '../ErrorNotice';
import { CostOverview } from '../maintenance/CostOverview';
import { ReminderForm } from '../maintenance/ReminderForm';
import { ReminderList } from '../maintenance/ReminderList';
import { ServiceEntryForm } from '../maintenance/ServiceEntryForm';
import { ServiceList } from '../maintenance/ServiceList';

interface VehicleMaintenanceProps {
  vehicleId: string;
  documents: StoredFile[];
}

type OpenForm = 'service' | 'reminder' | null;

export function VehicleMaintenance({ vehicleId, documents }: VehicleMaintenanceProps) {
  const reminders = useQuery(queries.vehicleReminders(vehicleId));
  const service = useQuery(queries.vehicleService(vehicleId));
  const costs = useQuery(queries.vehicleCosts(vehicleId));
  const [open, setOpen] = useState<OpenForm>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const toggle = (form: OpenForm) => setOpen((current) => (current === form ? null : form));
  const formMotion = {
    initial: { opacity: 0, height: 0 },
    animate: { opacity: 1, height: 'auto' },
    exit: { opacity: 0, height: 0 },
  };

  return (
    <>
      <section className="card section" aria-labelledby="reminders-heading">
        <div className="section__header">
          <h2 id="reminders-heading">Erinnerungen</h2>
          <button type="button" className="btn btn--small" aria-expanded={open === 'reminder'} onClick={() => toggle('reminder')}>
            Erinnerung anlegen
          </button>
        </div>
        {actionError && <ErrorNotice error={actionError} />}
        {reminders.error && <ErrorNotice error={reminders.error} onRetry={reminders.refetch} />}
        <AnimatePresence initial={false}>
          {open === 'reminder' && (
            <motion.div className="collapsible" {...formMotion}>
              <ReminderForm
                busy={busy}
                onSubmit={async (input) => {
                  const ok = await run(() => api.createReminder(vehicleId, input));
                  if (ok) setOpen(null);
                  return ok;
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {reminders.data?.length === 0 && <p className="muted">Noch keine Erinnerungen, z. B. für HU, Ölwechsel oder DSG-Öl.</p>}
        {reminders.data && reminders.data.length > 0 && (
          <ReminderList reminders={reminders.data} busy={busy} onDelete={(r) => run(() => api.deleteReminder(r.id))} />
        )}
      </section>

      <section className="card section" aria-labelledby="service-heading">
        <div className="section__header">
          <h2 id="service-heading">Wartungsheft</h2>
          <button type="button" className="btn btn--small" aria-expanded={open === 'service'} onClick={() => toggle('service')}>
            Wartung eintragen
          </button>
        </div>
        {service.error && <ErrorNotice error={service.error} onRetry={service.refetch} />}
        <AnimatePresence initial={false}>
          {open === 'service' && (
            <motion.div className="collapsible" {...formMotion}>
              <ServiceEntryForm
                documents={documents}
                busy={busy}
                onSubmit={async (_vehicle, input) => {
                  const ok = await run(() => api.createService(vehicleId, input));
                  if (ok) setOpen(null);
                  return ok;
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {service.data?.length === 0 && <p className="muted">Noch keine Einträge im Wartungsheft.</p>}
        {service.data && service.data.length > 0 && (
          <ServiceList entries={service.data} busy={busy} onDelete={(e) => run(() => api.deleteService(e.id))} />
        )}
      </section>

      <section className="card section" aria-labelledby="costs-heading">
        <div className="section__header">
          <h2 id="costs-heading">Kosten</h2>
        </div>
        {costs.error && <ErrorNotice error={costs.error} onRetry={costs.refetch} />}
        {costs.data && <CostOverview costs={costs.data} />}
      </section>
    </>
  );
}
