import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function ServicePage() {
  return (
    <div className="page">
      <PageHeader eyebrow="Pflege" title="Wartung & Dokumente" description="Erinnerungen, Wartungshistorie, Gutachten und Rechnungen." />
      <EmptyState title="Noch keine Einträge">
        Hier sammelst du Fahrzeugschein, Gutachten, Rechnungen und Wartungen. Erinnerungen an HU, Ölwechsel und Co. erscheinen
        automatisch.
      </EmptyState>
    </div>
  );
}
