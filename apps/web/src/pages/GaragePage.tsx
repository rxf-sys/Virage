import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useShell } from '../app/shell';
import { AddLabel } from '../components/AddLabel';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { GarageOverview } from '../components/GarageOverview';
import { PageHeader } from '../components/PageHeader';
import { VehicleCard } from '../components/VehicleCard';
import { BACKUP_URL } from '../lib/api';
import { queries } from '../lib/queries';
import { useCompactLayout } from '../lib/useMediaQuery';

export function GaragePage() {
  const { data: vehicles, error, isPending, refetch } = useQuery(queries.vehicles());
  const compact = useCompactLayout();
  const { openSearch } = useShell();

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
        menu={
          vehicles?.length
            ? {
                label: 'Weitere Aktionen',
                items: [
                  // Larger screens have it in the sidebar.
                  ...(compact ? [{ label: 'Suchen', onAction: openSearch }] : []),
                  { label: 'Backup herunterladen', href: BACKUP_URL, download: true, prominent: true },
                ],
              }
            : undefined
        }
      />
      {error && <ErrorNotice error={error} onRetry={refetch} />}
      {isPending && <p className="muted">Lade Fahrzeuge …</p>}
      {vehicles && vehicles.length === 0 && (
        <EmptyState
          icon="car"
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
        <>
          <GarageOverview />
          <section className="vehicle-grid" aria-label="Fahrzeuge">
            {vehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}
