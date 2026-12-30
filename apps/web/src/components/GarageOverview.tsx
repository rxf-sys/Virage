import { useQuery } from '@tanstack/react-query';
import { todayIso } from '@virage/shared';
import { Link } from 'react-router';
import { needsAttention } from '../lib/maintenance';
import { formatEuro } from '../lib/money';
import { queries } from '../lib/queries';
import { type Metric, Metrics } from './Metrics';
import { StatusText } from './StatusPill';

/** What matters across all vehicles, above the cards of the garage. */
export function GarageOverview() {
  const reminders = useQuery(queries.reminders());
  const documents = useQuery(queries.expiringDocuments());
  const projects = useQuery(queries.projects());
  const costs = useQuery(queries.costs());

  const due = reminders.data && documents.data && [...reminders.data, ...documents.data].filter(needsAttention);
  const overdue = due?.filter((entry) => entry.due.status === 'overdue').length ?? 0;
  const active = projects.data?.filter((p) => p.status === 'active').length ?? 0;
  const planned = projects.data?.filter((p) => p.status === 'planned').length ?? 0;
  const year = Number(todayIso().slice(0, 4));
  const spent = costs.data?.byYear.find((entry) => entry.year === year);

  const metrics: Metric[] = [
    {
      label: 'Fällig',
      value: (
        <Link to="/service" className="metric__link">
          {!due ? '–' : due.length === 0 ? 'Nichts' : `${due.length} ${due.length === 1 ? 'Termin' : 'Termine'}`}
        </Link>
      ),
      note:
        due &&
        (overdue > 0 ? (
          <StatusText status="overdue" label={`${overdue} überfällig`} />
        ) : due.length > 0 ? (
          <StatusText status="soon" label="in den nächsten 30 Tagen" />
        ) : (
          'alles im Plan'
        )),
    },
    {
      label: 'Projekte in Arbeit',
      value: (
        <Link to="/projects" className="metric__link">
          {projects.data ? active : '–'}
        </Link>
      ),
      note: projects.data && `${planned} geplant`,
    },
    {
      label: `Ausgaben ${year}`,
      value: (
        <Link to="/service" className="metric__link">
          {costs.data ? formatEuro(spent?.totalCents ?? 0) : '–'}
        </Link>
      ),
      note: costs.data && (spent?.fuelCents ? `davon ${formatEuro(spent.fuelCents)} Kraftstoff` : `${formatEuro(costs.data.totalCents)} insgesamt`),
    },
  ];

  return (
    <section className="card section" aria-label="Überblick">
      <Metrics items={metrics} />
    </section>
  );
}
