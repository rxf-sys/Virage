import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatEuro } from '../../lib/money';
import { describeProject, sortProjects } from '../../lib/projects';
import { queries } from '../../lib/queries';
import type { ProjectSummary } from '../../lib/types';
import { useBuildComparison } from '../../lib/useBuildComparison';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { BuildSection } from '../charts/BuildSection';
import { EmptyNote } from '../EmptyState';
import { ProjectList } from '../projects/ProjectList';
import { ProjectParts } from '../projects/ProjectParts';
import { QueryError } from '../QueryError';
import { Section } from '../Section';
import { StatusText } from '../StatusPill';

/** Of one project; the rest is there on request. */
const PARTS_SHOWN = 8;

/** Build tab: the parts of every project. On phones, completed projects are only links to their pages. */
export function VehicleProjects({ vehicleId }: { vehicleId: string }) {
  const compact = useCompactLayout();
  const projects = useQuery(queries.vehicleProjects(vehicleId));
  const parts = useQuery(queries.vehicleParts(vehicleId));
  const comparison = useBuildComparison(vehicleId);
  const newProject = (
    <Link to={`/projects/new?vehicle=${encodeURIComponent(vehicleId)}`} className="btn btn--small">
      Neues Projekt
    </Link>
  );

  const errors = (
    <>
      <QueryError query={projects} />
      <QueryError query={parts} />
    </>
  );

  if (projects.data?.length === 0) {
    return (
      <Section title="Projekte" query={projects} actions={newProject}>
        <EmptyNote icon="projects">Noch keine Umbauten. Lege ein Projekt an, dann sammelst du Teile, Preise und Belege an einer Stelle.</EmptyNote>
      </Section>
    );
  }
  // The sections have the names of the projects, so there is nothing to show before those are known.
  if (!projects.data || !parts.data) return errors;

  const onOwnPage = ({ status }: ProjectSummary) => compact && status === 'done';
  const completed = projects.data.filter(onOwnPage);

  return (
    <>
      {compact && comparison && <BuildSection title="Messfahrten" comparison={comparison} />}
      {errors}
      {sortProjects(projects.data.filter((project) => !onOwnPage(project))).map((project) => (
        <ProjectParts
          key={project.id}
          project={project}
          parts={parts.data.filter(({ projectId }) => projectId === project.id)}
          lead={<Summary project={project} />}
          limit={PARTS_SHOWN}
        />
      ))}
      {completed.length > 0 && (
        <Section title="Abgeschlossen">
          <ProjectList projects={completed} limit={5} />
        </Section>
      )}
      <div>{newProject}</div>
    </>
  );
}

function Summary({ project }: { project: ProjectSummary }) {
  const { totalCents, budgetCents } = project;
  return (
    <>
      {describeProject(project)}
      {budgetCents !== null && totalCents > budgetCents && (
        <>
          {' '}
          <StatusText status="alert" label={`${formatEuro(totalCents - budgetCents)} über dem Budget`} />
        </>
      )}
    </>
  );
}
