import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatEuro } from '../../lib/money';
import { queries } from '../../lib/queries';
import { PROJECT_STATUS_LABELS } from '../../lib/types';
import { AddLabel } from '../AddLabel';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { StatusPill } from '../StatusPill';

export function VehicleProjects({ vehicleId }: { vehicleId: string }) {
  const projects = useQuery(queries.vehicleProjects(vehicleId));
  return (
    <Section
      title="Projekte"
      query={projects}
      actions={
        <Link to={`/projects/new?vehicle=${encodeURIComponent(vehicleId)}`} className="btn btn--small">
          <AddLabel>Neues Projekt</AddLabel>
        </Link>
      }
    >
      {projects.data?.length === 0 && <EmptyNote icon="projects">Noch keine Projekte für dieses Fahrzeug.</EmptyNote>}
      {projects.data && projects.data.length > 0 && (
        <List limit={6}>
          {projects.data.map((project) => (
            <ListRow
              key={project.id}
              to={`/projects/${project.id}`}
              title={project.title}
              trailing={<StatusPill status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />}
            >
              <ListText>
                {[
                  `${project.partCount} ${project.partCount === 1 ? 'Teil' : 'Teile'}`,
                  formatEuro(project.totalCents),
                  project.budgetCents !== null && `Budget ${formatEuro(project.budgetCents)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
