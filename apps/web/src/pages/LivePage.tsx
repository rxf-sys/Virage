import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function LivePage() {
  return (
    <div className="page">
      <PageHeader eyebrow="OBD" title="Live-Daten" description="Motordaten über einen Bluetooth-Adapter oder aus VCDS-Logs." />
      <EmptyState title="Noch keine Aufzeichnungen">
        Live-Daten werden per Web Bluetooth in Chrome gelesen. VCDS-Logs lassen sich als CSV importieren und mit einer
        Fahrzeugversion verknüpfen.
      </EmptyState>
    </div>
  );
}
