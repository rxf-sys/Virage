import { Link } from 'react-router';
import { fileUrl } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { SERVICE_TYPE_LABELS, type ServiceEntry } from '../../lib/types';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText, ListValue } from '../List';
import { VehicleLabel } from '../VehicleLabel';

interface ServiceListProps {
  entries: ServiceEntry[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (entry: ServiceEntry) => void;
}

export function ServiceList({ entries, showVehicle = false, busy, onDelete }: ServiceListProps) {
  return (
    <List ordered limit={5}>
      {entries.map((e) => (
        <ListRow
          key={e.id}
          overline={showVehicle && e.vehicleLabel && <Link to={`/vehicles/${e.vehicleId}`}><VehicleLabel entry={e} /></Link>}
          title={e.title}
          trailing={<ListValue>{e.costCents !== null ? formatEuro(e.costCents) : '–'}</ListValue>}
          actions={
            onDelete && (
              <ActionMenu
                label={`Aktionen für ${e.title}`}
                disabled={busy}
                items={[
                  {
                    label: 'Löschen',
                    onAction: () => onDelete(e),
                    confirm: { title: 'Eintrag löschen?', text: `„${e.title}“ vom ${formatDate(e.date)} wird endgültig aus dem Wartungsheft gelöscht.` },
                  },
                ]}
              />
            )
          }
        >
          <ListText>
            {[
              formatDate(e.date),
              SERVICE_TYPE_LABELS[e.type],
              e.mileageKm !== null ? `${formatNumber(e.mileageKm)} km` : null,
              e.workshop,
            ]
              .filter(Boolean)
              .join(' · ')}
            {e.fileId && (
              <>
                {' · '}
                <a href={fileUrl(e.fileId)} target="_blank" rel="noreferrer">
                  Beleg
                </a>
              </>
            )}
          </ListText>
          {e.notes && <ListText>{e.notes}</ListText>}
        </ListRow>
      ))}
    </List>
  );
}
