import { Link } from 'react-router';
import { fileUrl } from '../../lib/api';
import { formatDate, formatNumber } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { SERVICE_TYPE_LABELS, type ServiceEntry } from '../../lib/types';

interface ServiceListProps {
  entries: ServiceEntry[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (entry: ServiceEntry) => void;
}

export function ServiceList({ entries, showVehicle = false, busy, onDelete }: ServiceListProps) {
  return (
    <ol className="service-list">
      {entries.map((e) => (
        <li key={e.id} className="service-entry">
          <span className="service-entry__date">{formatDate(e.date)}</span>
          <div className="service-entry__main">
            {showVehicle && e.vehicleLabel && (
              <Link to={`/vehicles/${e.vehicleId}`} className="reminder__vehicle">
                {e.vehicleLabel}
              </Link>
            )}
            <span className="service-entry__title">{e.title}</span>
            <span className="service-entry__meta">
              {[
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
            </span>
            {e.notes && <span className="service-entry__notes">{e.notes}</span>}
          </div>
          <span className="service-entry__cost">{e.costCents !== null ? formatEuro(e.costCents) : '–'}</span>
          {onDelete && (
            <button type="button" className="btn btn--small" disabled={busy} aria-label={`${e.title} löschen`} onClick={() => onDelete(e)}>
              Löschen
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}
