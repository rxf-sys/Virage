import { Link } from 'react-router';
import { fileUrl } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { SERVICE_TYPE_LABELS, type ServiceEntry } from '../../lib/types';
import { List, ListRow, ListText, ListValue } from '../List';

interface ServiceListProps {
  entries: ServiceEntry[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (entry: ServiceEntry) => void;
}

export function ServiceList({ entries, showVehicle = false, busy, onDelete }: ServiceListProps) {
  return (
    <List ordered>
      {entries.map((e) => (
        <ListRow
          key={e.id}
          overline={showVehicle && e.vehicleLabel && <Link to={`/vehicles/${e.vehicleId}`}>{e.vehicleLabel}</Link>}
          title={e.title}
          trailing={<ListValue>{e.costCents !== null ? formatEuro(e.costCents) : '–'}</ListValue>}
          actions={
            onDelete && (
              <button type="button" className="btn btn--small" disabled={busy} aria-label={`${e.title} löschen`} onClick={() => onDelete(e)}>
                Löschen
              </button>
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
