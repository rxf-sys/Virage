import type { Reminder } from '../../lib/types';
import type { Upcoming } from '../../lib/upcoming';
import { ActionLabel } from '../ActionLabel';

interface UpcomingActionProps {
  upcoming: Upcoming;
  /** For lists across all vehicles. */
  nameVehicle?: boolean;
  onComplete: (reminder: Reminder) => void;
}

/** What to do about something that is due: enter that it was done, or look at the document that runs out. */
export function UpcomingAction({ upcoming: { title, vehicleLabel, due, reminder, document }, nameVehicle = false, onComplete }: UpcomingActionProps) {
  const name = nameVehicle ? `${title}, ${vehicleLabel}` : title;
  if (document) {
    return (
      <a className="btn btn--small" href={document.url} target="_blank" rel="noreferrer" aria-label={`Öffnen: ${name}`}>
        <ActionLabel icon="document">Öffnen</ActionLabel>
      </a>
    );
  }
  if (!reminder || due.status === 'done') return null;
  return (
    <button type="button" className="btn btn--small" aria-label={`Erledigt: ${name}`} onClick={() => onComplete(reminder)}>
      <ActionLabel icon="check">Erledigt</ActionLabel>
    </button>
  );
}
