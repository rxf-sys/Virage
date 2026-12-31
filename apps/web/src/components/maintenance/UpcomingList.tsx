import { Link } from 'react-router';
import type { DueStatus, Reminder, StoredFile } from '../../lib/types';
import type { Upcoming } from '../../lib/upcoming';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { ActionMenu } from '../ActionMenu';
import { Icon, type IconName } from '../Icon';
import { List, ListRow, ListText } from '../List';
import { VehicleLabel } from '../VehicleLabel';
import { UpcomingAction } from './UpcomingAction';
import { UpcomingWhen } from './UpcomingWhen';
import { useCompletion } from './useCompletion';

const LOOKS: Record<DueStatus, { icon: IconName; tone: string }> = {
  overdue: { icon: 'faults', tone: 'red' },
  soon: { icon: 'clock', tone: 'orange' },
  ok: { icon: 'calendar', tone: 'gray' },
  unknown: { icon: 'unknown', tone: 'gray' },
  done: { icon: 'check', tone: 'green' },
};

interface UpcomingListProps {
  items: Upcoming[];
  /** For lists across all vehicles. */
  showVehicle?: boolean;
  /** Documents of the vehicle that can be attached to an entry. */
  documents?: StoredFile[];
  busy?: boolean;
  onDelete?: (reminder: Reminder) => void;
}

/** What is due, with the way to get it done. */
export function UpcomingList({ items, showVehicle = false, documents, busy, onDelete }: UpcomingListProps) {
  const compact = useCompactLayout();
  const { complete, sheet } = useCompletion(documents);
  const hasMenus = onDelete !== undefined && items.some(({ reminder }) => reminder);
  return (
    <div className={hasMenus ? 'upcoming upcoming--editable' : 'upcoming'}>
      <List>
        {items.map((item) => {
          const { icon, tone } = LOOKS[item.due.status];
          const { reminder } = item;
          const note = showVehicle ? null : item.note;
          return (
            <ListRow
              key={item.key}
              leading={
                <span className={`upcoming__sign tone--${tone}`}>
                  <Icon name={icon} size={24} />
                </span>
              }
              title={showVehicle ? <Link to={`/vehicles/${item.vehicleId}?tab=${reminder ? 'service' : 'data'}`}>{item.title}</Link> : item.title}
              trailing={showVehicle ? <VehicleLabel entry={item} /> : !compact && note && <span className="upcoming__note">{note}</span>}
              actions={
                <>
                  <UpcomingAction upcoming={item} nameVehicle={showVehicle} onComplete={complete} />
                  {reminder && onDelete && (
                    <ActionMenu
                      label={`Aktionen für ${item.title}`}
                      disabled={busy}
                      items={[
                        {
                          label: 'Löschen',
                          onAction: () => onDelete(reminder),
                          confirm: { title: 'Erinnerung löschen?', text: `„${item.title}“ wird endgültig gelöscht. Eingetragene Wartungen bleiben erhalten.` },
                        },
                      ]}
                    />
                  )}
                </>
              }
            >
              <UpcomingWhen upcoming={item} />
              {compact && note && <ListText>{note}</ListText>}
            </ListRow>
          );
        })}
      </List>
      {sheet}
    </div>
  );
}
