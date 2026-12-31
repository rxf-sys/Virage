import { EVENT_FILTERS, type EventFilter } from '../../lib/odometerLine';
import type { TimelineEntry } from '../../lib/types';

interface EventChipsProps {
  entries: TimelineEntry[];
  value: EventFilter;
  onChange: (filter: EventFilter) => void;
}

/** Reduces the entries of a car to one kind, and tells which kind has which colour. */
export function EventChips({ entries, value, onChange }: EventChipsProps) {
  const options = EVENT_FILTERS.filter(([filter]) => filter === 'all' || entries.some(({ kind }) => kind === filter));
  // With entries of one kind, there is nothing to choose.
  if (options.length < 3) return null;
  return (
    <div className="chip-row" role="group" aria-label="Arten von Einträgen">
      {options.map(([filter, label]) => (
        <button key={filter} type="button" className="chip" aria-pressed={value === filter} onClick={() => onChange(filter)}>
          {filter !== 'all' && <i className={`event event--${filter}`} />}
          {label}
        </button>
      ))}
    </div>
  );
}
