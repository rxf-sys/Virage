import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { AddLabel } from '../components/AddLabel';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { VehicleCard } from '../components/VehicleCard';
import { BACKUP_URL } from '../lib/api';
import { queries } from '../lib/queries';
import { DURATION, EASE_OUT, STAGGER } from '../lib/motion';

export function GaragePage() {
  const { data: vehicles, error, isPending, refetch } = useQuery(queries.vehicles());
  const reduceMotion = useReducedMotion();

  return (
    <div className="page">
      <PageHeader
        title="Meine Garage"
        description={vehicles?.length ? `${vehicles.length} ${vehicles.length === 1 ? 'Fahrzeug' : 'Fahrzeuge'}` : 'Deine Fahrzeuge, ihre Umbauten und ihre Geschichte.'}
        add={
          vehicles?.length ? (
            <Link to="/vehicles/new" className="btn btn--primary">
              <AddLabel>Fahrzeug hinzufügen</AddLabel>
            </Link>
          ) : undefined
        }
        menu={vehicles?.length ? { label: 'Weitere Aktionen', items: [{ label: 'Backup herunterladen', href: BACKUP_URL, download: true, prominent: true }] } : undefined}
      />
      {error && <ErrorNotice error={error} onRetry={refetch} />}
      {isPending && <p className="muted">Lade Fahrzeuge …</p>}
      {vehicles && vehicles.length === 0 && (
        <EmptyState
          title="Noch keine Fahrzeuge"
          action={
            <Link to="/vehicles/new" className="btn btn--primary">
              Fahrzeug hinzufügen
            </Link>
          }
        >
          Lege dein erstes Fahrzeug an. Stammdaten, Fotos und Dokumente kannst du jederzeit ergänzen.
        </EmptyState>
      )}
      {vehicles && vehicles.length > 0 && (
        <section className="vehicle-grid" aria-label="Fahrzeuge">
          {vehicles.map((vehicle, index) => (
            <motion.div
              key={vehicle.id}
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DURATION.slow, delay: index * STAGGER, ease: EASE_OUT }}
            >
              <VehicleCard vehicle={vehicle} />
            </motion.div>
          ))}
        </section>
      )}
    </div>
  );
}
