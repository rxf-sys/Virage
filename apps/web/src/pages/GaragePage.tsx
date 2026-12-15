import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function GaragePage() {
  return (
    <div className="page">
      <PageHeader eyebrow="Virtuelle Garage" title="Meine Garage" description="Deine Fahrzeuge, ihre Umbauten und ihre Geschichte." />
      <EmptyState title="Noch keine Fahrzeuge">
        Hier erscheinen deine Fahrzeuge mit Stammdaten, Fotos und aktuellem Umbaustand. Das Anlegen von Fahrzeugen folgt als
        nächster Ausbauschritt.
      </EmptyState>
    </div>
  );
}
