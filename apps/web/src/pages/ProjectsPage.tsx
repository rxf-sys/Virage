import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { PARTS_ITEM } from '../app/navigation';
import { AddLabel } from '../components/AddLabel';
import { EmptyState } from '../components/EmptyState';
import { QueryError } from '../components/QueryError';
import { PageHeader } from '../components/PageHeader';
import { ProjectCard } from '../components/ProjectCard';
import { queries } from '../lib/queries';
import { formatEuro } from '../lib/money';
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../lib/types';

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
              <AddLabel>Neues Projekt</AddLabel>
            </Link>
          ) : undefined
        }
        menu={{ label: 'Weitere Aktionen', items: [{ label: PARTS_ITEM.label, href: PARTS_ITEM.to, prominent: true }] }}
      />
      <QueryError query={projects} />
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
      {PROJECT_STATUSES.map((status) => {
        const group = list.filter((p) => p.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status} className="project-group" aria-labelledby={`group-${status}`}>
            <h2 id={`group-${status}`} className="project-group__title">
              {PROJECT_STATUS_LABELS[status]} <span className="muted">{group.length}</span>
            </h2>
            <div className="project-grid">
              {group.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
