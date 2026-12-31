import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { PARTS_ITEM } from '../app/navigation';
import { ActionLabel } from '../components/ActionLabel';
import { EmptyState } from '../components/EmptyState';
import { QueryError } from '../components/QueryError';
import { PageHeader } from '../components/PageHeader';
import { ProjectList } from '../components/projects/ProjectList';
import { Section } from '../components/Section';
import { vehicleName } from '../lib/format';
import { formatEuro } from '../lib/money';
import { queries } from '../lib/queries';

export function ProjectsPage() {
  const projects = useQuery(queries.projects());
  const vehicles = useQuery(queries.vehicles());
  const hasVehicles = (vehicles.data?.length ?? 0) > 0;
  const list = projects.data ?? [];
  const spent = list.reduce((sum, p) => sum + p.spentCents, 0);

  return (
    <div className="page">
      <PageHeader
        title="Projekte"
        description={
          list.length > 0
            ? `${list.length} ${list.length === 1 ? 'Projekt' : 'Projekte'} · ${formatEuro(spent)} ausgegeben`
            : 'Geplante Umbauten mit Teilen, Budget und Eintragungsstatus.'
        }
        add={
          hasVehicles && list.length > 0 ? (
            <Link to="/projects/new" className="btn btn--primary">
              <ActionLabel>Neues Projekt</ActionLabel>
            </Link>
          ) : undefined
        }
        menu={{ label: 'Weitere Aktionen', items: [{ label: PARTS_ITEM.label, href: PARTS_ITEM.to, prominent: true }] }}
      />
      <QueryError query={projects} />
      <QueryError query={vehicles} />
      {projects.isPending && <p className="muted">Lade Projekte …</p>}
      {projects.data && list.length === 0 && vehicles.data && (
        <EmptyState
          icon="projects"
          title="Noch keine Projekte"
          action={
            hasVehicles ? (
              <Link to="/projects/new" className="btn btn--primary">
                Neues Projekt
              </Link>
            ) : (
              <Link to="/vehicles/new" className="btn btn--primary">
                Fahrzeug hinzufügen
              </Link>
            )
          }
        >
          {hasVehicles
            ? 'Plane deinen ersten Umbau. Wenn du ein Projekt abschließt, speichert Virage den neuen Stand als Version.'
            : 'Projekte gehören zu einem Fahrzeug. Lege zuerst ein Fahrzeug an.'}
        </EmptyState>
      )}
      {vehicles.data?.map((vehicle) => {
        const own = list.filter(({ vehicleId }) => vehicleId === vehicle.id);
        if (own.length === 0) return null;
        return (
          <Section key={vehicle.id} title={vehicleName(vehicle)} to={`/vehicles/${vehicle.id}?tab=build`}>
            <ProjectList projects={own} />
          </Section>
        );
      })}
    </div>
  );
}
