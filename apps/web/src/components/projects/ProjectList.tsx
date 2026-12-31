import { Link } from 'react-router';
import { formatWholeEuro } from '../../lib/money';
import { sortProjects } from '../../lib/projects';
import { PROJECT_STATUS_LABELS, type ProjectSummary } from '../../lib/types';
import { BudgetTrack } from '../BudgetBar';
import { List } from '../List';
import { StatusText } from '../StatusPill';
import { VehicleLabel } from '../VehicleLabel';

interface ProjectListProps {
  projects: ProjectSummary[];
  /** Where projects of several vehicles come together. */
  showVehicle?: boolean;
  limit?: number;
}

/** What every project has cost so far and will still cost, against its budget. */
export function ProjectList({ projects, showVehicle = false, limit }: ProjectListProps) {
  return (
    <List limit={limit}>
      {sortProjects(projects).map((project) => (
        <ProjectRow key={project.id} project={project} showVehicle={showVehicle} />
      ))}
    </List>
  );
}

function ProjectRow({ project, showVehicle }: { project: ProjectSummary; showVehicle: boolean }) {
  const { id, title, status, partCount, spentCents, totalCents, budgetCents } = project;
  const planned = totalCents - spentCents;
  const over = budgetCents === null ? 0 : totalCents - budgetCents;
  const state = [
    PROJECT_STATUS_LABELS[status],
    partCount === 0 ? 'noch keine Teile' : `${partCount} ${partCount === 1 ? 'Teil' : 'Teile'}`,
    planned > 0 && `${formatWholeEuro(planned)} noch geplant`,
  ];
  return (
    <Link to={`/projects/${id}`} className="list__row--action project">
      <span className="project__title">{title}</span>
      <span className="project__sum">
        <strong>{formatWholeEuro(spentCents)}</strong>
        {budgetCents !== null && ` von ${formatWholeEuro(budgetCents)}`}
      </span>
      <span className="project__state">
        <span>{state.filter(Boolean).join(', ')}</span>
        {over > 0 && <StatusText status="alert" label={`${formatWholeEuro(over)} über dem Budget`} />}
      </span>
      {showVehicle && (
        <span className="project__vehicle">
          <VehicleLabel entry={project} />
        </span>
      )}
      <BudgetTrack spentCents={spentCents} totalCents={totalCents} budgetCents={budgetCents} />
    </Link>
  );
}
