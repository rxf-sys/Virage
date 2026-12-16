import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { api } from '../../lib/api';
import type { StoredFile } from '../../lib/types';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { CostOverview } from '../maintenance/CostOverview';
import { ReminderForm } from '../maintenance/ReminderForm';
import { ReminderList } from '../maintenance/ReminderList';
import { ServiceEntryForm } from '../maintenance/ServiceEntryForm';
import { ServiceList } from '../maintenance/ServiceList';

interface VehicleMaintenanceProps {
  vehicleId: string;
  documents: StoredFile[];
  /** Called after a change that can affect the vehicle (mileage) or its change log. */
  onChanged: () => void;
}

type OpenForm = 'service' | 'reminder' | null;

export function VehicleMaintenance({ vehicleId, documents, onChanged }: VehicleMaintenanceProps) {
  const reminders = useAsync(() => api.listVehicleReminders(vehicleId), [vehicleId]);
  const service = useAsync(() => api.listVehicleService(vehicleId), [vehicleId]);
  const costs = useAsync(() => api.vehicleCosts(vehicleId), [vehicleId]);
  const [open, setOpen] = useState<OpenForm>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      reminders.reload();
      service.reload();
      costs.reload();
      onChanged();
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
        {reminders.error && <ErrorNotice error={reminders.error} onRetry={reminders.reload} />}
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
        {service.error && <ErrorNotice error={service.error} onRetry={service.reload} />}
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
        {costs.error && <ErrorNotice error={costs.error} onRetry={costs.reload} />}
        {costs.data && <CostOverview costs={costs.data} />}
      </section>
    </>
  );
}
