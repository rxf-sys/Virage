import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function ProjectsPage() {
  return (
    <div className="page">
      <PageHeader eyebrow="Umbauten" title="Projekte" description="Geplante Umbauten mit Teilen, Budget und Eintragungsstatus." />
      <EmptyState title="Noch keine Projekte">
        Projekte gehören zu einem Fahrzeug. Sobald ein Fahrzeug angelegt ist, kannst du hier Umbauten planen und als neue Version
        übernehmen.
      </EmptyState>
    </div>
  );
}
