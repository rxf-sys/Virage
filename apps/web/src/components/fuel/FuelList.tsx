import { formatDate, formatNumber } from '../../lib/format';
import { formatConsumption, formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import type { FuelEntry, FuelInterval } from '../../lib/types';

interface FuelListProps {
  entries: FuelEntry[];
  intervals: FuelInterval[];
  busy?: boolean;
  onDelete?: (entry: FuelEntry) => void;
}

/** Fills, newest first, with the consumption measured up to each full fill. */
export function FuelList({ entries, intervals, busy, onDelete }: FuelListProps) {
  const byEntry = new Map(intervals.map((i) => [i.entryId, i]));
  return (
    <ol className="service-list">
      {entries.map((e) => {
        const interval = byEntry.get(e.id);
        return (
          <li key={e.id} className="service-entry">
            <span className="service-entry__date">{formatDate(e.date)}</span>
            <div className="service-entry__main">
              <span className="service-entry__title">
                {formatLitres(e.volumeMl)}
                {!e.fullTank && <span className="fuel-partial"> · Teilbetankung</span>}
              </span>
              <span className="service-entry__meta">
                {[
                  `${formatNumber(e.mileageKm)} km`,
                  formatPricePerLitre(e.totalCents / (e.volumeMl / 1000)),
                  interval ? `${formatConsumption(interval.litresPer100Km)} auf ${formatNumber(interval.distanceKm)} km` : null,
                  e.station,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {e.notes && <span className="service-entry__notes">{e.notes}</span>}
            </div>
            <span className="service-entry__cost">{formatEuro(e.totalCents)}</span>
            {onDelete && (
              <button
                type="button"
                className="btn btn--small"
                disabled={busy}
                aria-label={`Tankfüllung vom ${formatDate(e.date)} löschen`}
                onClick={() => onDelete(e)}
              >
                Löschen
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
