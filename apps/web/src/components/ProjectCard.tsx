import { Link } from 'react-router';
import { formatEuro } from '../lib/money';
import { PROJECT_STATUS_LABELS, type ProjectSummary } from '../lib/types';
import { BudgetBar } from './BudgetBar';
import { StatusPill } from './StatusPill';
import { VehicleLabel } from './VehicleLabel';

export function ProjectCard({ project, showVehicle = true }: { project: ProjectSummary; showVehicle?: boolean }) {
  return (
    <Link to={`/projects/${project.id}`} className="list__row--action project-card">
      <div className="project-card__head">
        <div>
          {showVehicle && <span className="project-card__vehicle"><VehicleLabel entry={project} /></span>}
          <h3 className="project-card__title">{project.title}</h3>
        </div>
        <StatusPill status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
      </div>
      <p className="project-card__meta">
        {project.partCount} {project.partCount === 1 ? 'Teil' : 'Teile'} · {formatEuro(project.totalCents)}
      </p>
      <BudgetBar spentCents={project.spentCents} totalCents={project.totalCents} budgetCents={project.budgetCents} />
    </Link>
  );
}
