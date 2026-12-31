import { useQuery } from '@tanstack/react-query';
import { addDays, SOON_DAYS, todayIso } from '@virage/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { queries } from '../lib/queries';
import { describeAll, isNear, summarizeUpcoming, type Upcoming, upcomingOf } from '../lib/upcoming';
import { useCompactLayout } from '../lib/useMediaQuery';
import { EmptyNote } from './EmptyState';
import { Icon } from './Icon';
import { UpcomingList } from './maintenance/UpcomingList';
import { QueryError } from './QueryError';
import { Section } from './Section';

const DAYS_AHEAD = 90;

/** What comes up next on all vehicles; what is further away is there on request. */
export function GarageDue() {
  const compact = useCompactLayout();
  const reminders = useQuery(queries.reminders());
  const documents = useQuery(queries.expiringDocuments());
  const [showsAll, setShowsAll] = useState(false);

  const ahead = upcomingOf(reminders.data ?? [], documents.data ?? []).filter(({ due }) => due.status !== 'done');
  const until = addDays(todayIso(), compact ? SOON_DAYS : DAYS_AHEAD);
  const shown = showsAll ? ahead : ahead.filter((upcoming) => isNear(upcoming, until));
  const known = reminders.data !== undefined && documents.data !== undefined;

  return (
    <Section
      title="Fällig"
      lead={known && ahead.length > 0 && <Summary upcoming={ahead} />}
      query={reminders}
      actions={
        <Link to="/notifications" className="btn btn--icon" aria-label="Benachrichtigungen">
          <Icon name="reminder" />
        </Link>
      }
    >
      <QueryError query={documents} />
      {known && ahead.length === 0 && <EmptyNote icon="reminder">Noch keine Erinnerungen. Lege sie auf der Seite eines Fahrzeugs unter Wartung an.</EmptyNote>}
      {shown.length > 0 && <UpcomingList items={shown} showVehicle />}
      {shown.length < ahead.length && (
        <button type="button" className="list__more" onClick={() => setShowsAll(true)}>
          {describeAll(ahead)}
        </button>
      )}
    </Section>
  );
}

function Summary({ upcoming }: { upcoming: Upcoming[] }) {
  const { overdue, soon } = summarizeUpcoming(upcoming);
  return (
    <>
      {overdue && <strong>{overdue}</strong>}
      {overdue && soon && ', '}
      {soon}.
    </>
  );
}
