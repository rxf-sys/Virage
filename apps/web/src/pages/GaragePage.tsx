import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useShell } from '../app/shell';
import { ActionLabel } from '../components/ActionLabel';
import { BackupNotice } from '../components/backup/BackupNotice';
import { EmptyState } from '../components/EmptyState';
import { GarageLineup } from '../components/GarageLineup';
import { GarageOverview } from '../components/GarageOverview';
import { PageHeader } from '../components/PageHeader';
import { QueryError } from '../components/QueryError';
import { BACKUP_URL } from '../lib/api';
import { queries } from '../lib/queries';
import { useCompactLayout } from '../lib/useMediaQuery';

export function GaragePage() {
  const query = useQuery(queries.vehicles());
  const { data: vehicles, isPending } = query;
  const compact = useCompactLayout();
  const { openSearch } = useShell();

  return (
    <div className="page">
      <PageHeader
        title="Meine Garage"
        description={vehicles?.length === 0 && 'Deine Fahrzeuge, ihre Umbauten und ihre Geschichte.'}
        add={
          vehicles?.length ? (
            <Link to="/vehicles/new" className="btn btn--primary">
              <ActionLabel>Fahrzeug hinzufügen</ActionLabel>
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
      {vehicles && vehicles.length > 0 && <GarageLineup vehicles={vehicles} />}
      <BackupNotice />
      <QueryError query={query} />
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
      {vehicles && vehicles.length > 0 && <GarageOverview />}
    </div>
  );
}
