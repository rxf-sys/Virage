import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { ProjectCard } from '../components/ProjectCard';
import { api } from '../lib/api';
import { formatEuro } from '../lib/money';
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../lib/types';
import { useAsync } from '../lib/useAsync';

export function ProjectsPage() {
  const projects = useAsync(() => api.listProjects(), []);
  const vehicles = useAsync(() => api.listVehicles(), []);
  const reduceMotion = useReducedMotion();
  const hasVehicles = (vehicles.data?.length ?? 0) > 0;
  const list = projects.data ?? [];
  const spent = list.reduce((sum, p) => sum + p.spentCents, 0);

  const newLink = (
    <Link to="/projects/new" className="btn btn--primary">
      Neues Projekt
    </Link>
  );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Umbauten"
        title="Projekte"
        description={
          list.length > 0
            ? `${list.length} ${list.length === 1 ? 'Projekt' : 'Projekte'} · ${formatEuro(spent)} ausgegeben`
            : 'Geplante Umbauten mit Teilen, Budget und Eintragungsstatus.'
        }
        actions={hasVehicles && list.length > 0 ? newLink : undefined}
      />
      {projects.error && <ErrorNotice error={projects.error} onRetry={projects.reload} />}
      {projects.loading && !projects.data && <p className="muted">Lade Projekte …</p>}
      {projects.data && list.length === 0 && vehicles.data && (
        <EmptyState
          title="Noch keine Projekte"
          action={
            hasVehicles ? (
              newLink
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
              {group.map((project, index) => (
                <motion.div
                  key={project.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05, ease: [0.2, 0.7, 0.2, 1] }}
                >
                  <ProjectCard project={project} />
                </motion.div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
