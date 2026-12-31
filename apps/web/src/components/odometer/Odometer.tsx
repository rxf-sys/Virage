import { formatDate, formatNumber } from '../../lib/format';
import { describePace } from '../../lib/timeline';
import type { Timeline } from '../../lib/types';

interface OdometerProps {
  mileageKm: number | null;
  timeline: Timeline | undefined;
  onEnterMileage: () => void;
}

/** What the car has behind it: the largest number of the app. */
export function Odometer({ mileageKm, timeline, onEnterMileage }: OdometerProps) {
  const pace = timeline && describePace(timeline.kmPerMonth);
  const note = [timeline?.readingDate && `Stand ${formatDate(timeline.readingDate)}`, pace && `rund ${pace}`].filter(Boolean);
  return (
    <div className="line__odometer">
      {mileageKm === null ? (
        <button type="button" className="btn" onClick={onEnterMileage}>
          Kilometerstand eintragen
        </button>
      ) : (
        <p className="odometer">
          {formatNumber(mileageKm)}
          <span className="odometer__unit"> km</span>
        </p>
      )}
      {note.length > 0 && <p className="line__note">{note.join(', ')}</p>}
    </div>
  );
}
