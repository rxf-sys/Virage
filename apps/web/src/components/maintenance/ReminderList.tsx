import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import type { Reminder } from '../../lib/types';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText } from '../List';
import { StatusPill } from '../StatusPill';
import { VehicleLabel } from '../VehicleLabel';

interface ReminderListProps {
  reminders: Reminder[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (reminder: Reminder) => void;
}

export function ReminderList({ reminders, showVehicle = false, busy, onDelete }: ReminderListProps) {
  return (
    <List limit={6}>
      {reminders.map((r) => (
        <ListRow
          key={r.id}
          overline={showVehicle && <Link to={`/vehicles/${r.vehicleId}`}><VehicleLabel entry={r} /></Link>}
          title={r.title}
          trailing={<StatusPill status={r.due.status} label={DUE_LABELS[r.due.status]} />}
          actions={
            onDelete && (
              <ActionMenu
                label={`Aktionen für ${r.title}`}
                disabled={busy}
                items={[
                  {
                    label: 'Löschen',
                    onAction: () => onDelete(r),
                    confirm: { title: 'Erinnerung löschen?', text: `„${r.title}“ wird endgültig gelöscht. Das Wartungsheft bleibt unverändert.` },
                  },
                ]}
              />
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
