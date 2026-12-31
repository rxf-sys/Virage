import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { EventFilter } from '../../lib/odometerLine';
import { queries } from '../../lib/queries';
import type { Reminder, StoredFile, Timeline, Vehicle } from '../../lib/types';
import { expiringOf, type Upcoming, upcomingOf } from '../../lib/upcoming';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { useCompletion } from '../maintenance/useCompletion';
import { QueryError } from '../QueryError';
import { CompactLine } from './CompactLine';
import { WideLine } from './WideLine';

export interface LineProps {
  vehicle: Vehicle;
  /** Undefined until it is known, as `upcoming`. */
  timeline: Timeline | undefined;
  upcoming: Upcoming[] | undefined;
  filter: EventFilter;
  onFilter: (filter: EventFilter) => void;
  onEnterMileage: () => void;
  onComplete: (reminder: Reminder) => void;
}

interface OdometerLineProps {
  vehicle: Vehicle;
  documents: StoredFile[];
  onEnterMileage: () => void;
}

/** The car on its own odometer: what was lies behind it, what is due lies ahead. */
export function OdometerLine({ vehicle, documents, onEnterMileage }: OdometerLineProps) {
  const compact = useCompactLayout();
  const timeline = useQuery(queries.vehicleTimeline(vehicle.id));
  const reminders = useQuery(queries.vehicleReminders(vehicle.id));
  const [chosen, setChosen] = useState<EventFilter>('all');
  const { complete, sheet } = useCompletion(documents);

  const upcoming = reminders.data && upcomingOf(reminders.data, expiringOf(vehicle, documents)).filter(({ due }) => due.status !== 'done');
  // The last entry of the chosen kind may be gone by now.
  const filter = timeline.data?.entries.some(({ kind }) => kind === chosen) ? chosen : 'all';
  const Line = compact ? CompactLine : WideLine;

  return (
    <section className="line" aria-label="Kilometerlinie">
      <Line
        vehicle={vehicle}
        timeline={timeline.data}
        upcoming={upcoming}
        filter={filter}
        onFilter={setChosen}
        onEnterMileage={onEnterMileage}
        onComplete={complete}
      />
      <QueryError query={timeline} />
      <QueryError query={reminders} />
      {sheet}
    </section>
  );
}
