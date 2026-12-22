import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { queries } from '../../lib/queries';
import { ErrorNotice } from '../ErrorNotice';
import { ProjectCard } from '../ProjectCard';

export function VehicleProjects({ vehicleId }: { vehicleId: string }) {
  const projects = useQuery(queries.vehicleProjects(vehicleId));
  return (
    <section className="card section" aria-labelledby="projects-heading">
      <div className="section__header">
        <h2 id="projects-heading">Projekte</h2>
        <Link to={`/projects/new?vehicle=${encodeURIComponent(vehicleId)}`} className="btn btn--small">
          Neues Projekt
        </Link>
      </div>
      {projects.error && <ErrorNotice error={projects.error} onRetry={projects.refetch} />}
      {projects.data?.length === 0 && <p className="muted">Noch keine Projekte für dieses Fahrzeug.</p>}
      {projects.data && projects.data.length > 0 && (
        <div className="project-grid">
          {projects.data.map((project) => (
            <ProjectCard key={project.id} project={project} showVehicle={false} />
          ))}
        </div>
      )}
    </section>
  );
}
