import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BudgetBar } from '../components/BudgetBar';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { ProjectForm } from '../components/projects/ProjectForm';
import { ProjectParts } from '../components/projects/ProjectParts';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { queries } from '../lib/queries';
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES, type UpdatedProject } from '../lib/types';
import { useAction } from '../lib/useAction';

export function ProjectPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const project = useQuery(queries.project(id));
  const { busy, error, run } = useAction();
  const [createdVersion, setCreatedVersion] = useState<UpdatedProject['createdVersion']>(null);
  const [editing, setEditing] = useState(false);

  if (project.error && !project.data) {
    return (
      <div className="page">
        <ErrorNotice error={project.error} onRetry={project.refetch} />
        <Link to="/projects">Zu den Projekten</Link>
      </div>
    );
  }
  if (!project.data) return <p className="muted">Lade Projekt …</p>;
  const p = project.data;

  async function deleteProject() {
    if (await run(() => api.deleteProject(p.id))) navigate('/projects');
  }

  return (
    <div className="page">
      <PageHeader
        back={{ to: '/projects', label: 'Projekte' }}
        title={p.title}
        description={
          <>
            <Link to={`/vehicles/${p.vehicleId}`}>{p.vehicleLabel}</Link>
            {p.completedAt && ` · Abgeschlossen am ${formatDate(p.completedAt)}`}
          </>
        }
        menu={{
          label: 'Aktionen für das Projekt',
          disabled: busy,
          items: [
            { label: 'Bearbeiten', onAction: () => setEditing(true) },
            {
              label: 'Projekt löschen',
              onAction: () => void deleteProject(),
              confirm: {
                title: 'Projekt löschen?',
                text: 'Das Projekt wird mit allen Teilen gelöscht. Gespeicherte Versionen bleiben erhalten.',
                confirmLabel: 'Endgültig löschen',
              },
            },
          ],
        }}
      />
      <Sheet title="Projekt bearbeiten" isOpen={editing} onOpenChange={setEditing}>
        <ProjectForm project={p} onSubmit={(input) => api.updateProject(p.id, input)} />
      </Sheet>

      <AnimatePresence>
        {createdVersion && (
          <motion.div
            className="notice notice--success"
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <span>
              Version V{createdVersion.number} „{createdVersion.label}“ gespeichert.
            </span>
            <Link to={`/vehicles/${p.vehicleId}/compare?to=${createdVersion.id}`} className="btn btn--small">
              Änderungen ansehen
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <ErrorNotice error={error} />}

      <section className="card section" aria-label="Übersicht">
        <SegmentedControl
          kind="buttons"
          label="Status"
          options={PROJECT_STATUSES.map((status) => [status, PROJECT_STATUS_LABELS[status]] as const)}
          value={p.status}
          disabled={busy}
          onChange={(status) =>
            void run(async () => {
              const updated = await api.updateProject(p.id, { status });
              setCreatedVersion(updated.createdVersion);
            })
          }
        />
        {p.description && <p className="project-overview__description">{p.description}</p>}
        <BudgetBar spentCents={p.spentCents} totalCents={p.totalCents} budgetCents={p.budgetCents} />
        {p.status !== 'done' && <p className="muted">Beim Abschließen speichert Virage den Stand des Fahrzeugs als neue Version.</p>}
      </section>

      <ProjectParts projectId={p.id} parts={p.parts} />
    </div>
  );
}
