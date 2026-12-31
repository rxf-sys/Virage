import { useQuery } from '@tanstack/react-query';
import { queries } from '../lib/queries';
import { CostSection } from './charts/CostSection';
import { PendingChart } from './charts/PendingChart';
import { GarageDue } from './GarageDue';
import { ProjectList } from './projects/ProjectList';
import { QueryError } from './QueryError';
import { Section } from './Section';

/** What matters across all vehicles, below the cars: what is due, what was spent and what is being worked on. */
export function GarageOverview() {
  const costs = useQuery(queries.costs());
  const projects = useQuery(queries.projects());
  const unfinished = projects.data?.filter(({ status }) => status !== 'done') ?? [];

  return (
    <div className="columns">
      <GarageDue />
      <div className="columns__stack">
        {costs.data ? <CostSection title="Ausgaben" to="/costs" costs={costs.data} /> : <PendingChart title="Ausgaben" query={costs} />}
        <QueryError query={projects} />
        {unfinished.length > 0 && (
          <Section title="Projekte" to="/projects">
            <ProjectList projects={unfinished} showVehicle limit={5} />
          </Section>
        )}
      </div>
    </div>
  );
}
