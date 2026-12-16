import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { FuelEntryForm } from '../fuel/FuelEntryForm';
import { FuelList } from '../fuel/FuelList';
import { FuelStatsTiles } from '../fuel/FuelStatsTiles';

interface VehicleFuelProps {
  vehicleId: string;
  /** Called after a change that can affect the vehicle (mileage) or its change log. */
  onChanged: () => void;
}

const formMotion = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: 'auto' },
  exit: { opacity: 0, height: 0 },
};

export function VehicleFuel({ vehicleId, onChanged }: VehicleFuelProps) {
  const log = useAsync(() => api.getFuelLog(vehicleId), [vehicleId]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      log.reload();
      onChanged();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const entries = log.data?.entries ?? [];

  return (
    <section className="card section" aria-labelledby="fuel-heading">
      <div className="section__header">
        <h2 id="fuel-heading">Tankbuch</h2>
        <button type="button" className="btn btn--small" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Tankfüllung eintragen
        </button>
      </div>
      {actionError && <ErrorNotice error={actionError} />}
      {log.error && <ErrorNotice error={log.error} onRetry={log.reload} />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="collapsible" {...formMotion}>
            <FuelEntryForm
              busy={busy}
              onSubmit={async (input) => {
                const ok = await run(() => api.createFuel(vehicleId, input));
                if (ok) setOpen(false);
                return ok;
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {log.data && entries.length === 0 && (
        <p className="muted">Noch keine Tankfüllungen. Der Verbrauch wird zwischen zwei vollen Tankfüllungen berechnet.</p>
      )}
      {log.data && entries.length > 0 && (
        <>
          <FuelStatsTiles stats={log.data.stats} />
          {log.data.stats.avgLitresPer100Km === null && (
            <p className="muted">Für den Verbrauch braucht es mindestens zwei volle Tankfüllungen.</p>
          )}
          <FuelList
            entries={entries}
            intervals={log.data.stats.intervals}
            busy={busy}
            onDelete={(e) => run(() => api.deleteFuel(e.id))}
          />
        </>
      )}
    </section>
  );
}
