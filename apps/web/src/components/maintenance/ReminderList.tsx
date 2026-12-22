import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import type { Reminder } from '../../lib/types';
import { List, ListRow, ListText } from '../List';
import { StatusPill } from '../StatusPill';

interface ReminderListProps {
  reminders: Reminder[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (reminder: Reminder) => void;
}

export function ReminderList({ reminders, showVehicle = false, busy, onDelete }: ReminderListProps) {
  return (
    <List>
      {reminders.map((r) => (
        <ListRow
          key={r.id}
          overline={showVehicle && <Link to={`/vehicles/${r.vehicleId}`}>{r.vehicleLabel}</Link>}
          title={r.title}
          trailing={<StatusPill status={`due-${r.due.status}`} label={DUE_LABELS[r.due.status]} />}
          actions={
            onDelete && (
              <button type="button" className="btn btn--small" disabled={busy} aria-label={`${r.title} löschen`} onClick={() => onDelete(r)}>
                Löschen
              </button>
            )
          }
        >
          <ListText>
            {describeDue(r.due)}
            {r.due.nextDate && r.due.status !== 'done' && ` · ${formatDate(r.due.nextDate)}`}
          </ListText>
        </ListRow>
      ))}
    </List>
  );
}
