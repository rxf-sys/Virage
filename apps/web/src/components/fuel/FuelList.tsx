import { formatDate, formatNumber } from '../../lib/format';
import { formatConsumption, formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import type { FuelEntry, FuelInterval } from '../../lib/types';
import { List, ListRow, ListText, ListValue } from '../List';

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
    <List ordered>
      {entries.map((e) => {
        const interval = byEntry.get(e.id);
        return (
          <ListRow
            key={e.id}
            title={
              <>
                {formatLitres(e.volumeMl)}
                {!e.fullTank && <span className="fuel-partial"> · Teilbetankung</span>}
              </>
            }
            trailing={<ListValue>{formatEuro(e.totalCents)}</ListValue>}
            actions={
              onDelete && (
                <button
                  type="button"
                  className="btn btn--small"
                  disabled={busy}
                  aria-label={`Tankfüllung vom ${formatDate(e.date)} löschen`}
                  onClick={() => onDelete(e)}
                >
                  Löschen
                </button>
              )
            }
          >
            <ListText>
              {[
                formatDate(e.date),
                `${formatNumber(e.mileageKm)} km`,
                formatPricePerLitre(e.totalCents / (e.volumeMl / 1000)),
                interval ? `${formatConsumption(interval.litresPer100Km)} auf ${formatNumber(interval.distanceKm)} km` : null,
                e.station,
              ]
                .filter(Boolean)
                .join(' · ')}
            </ListText>
            {e.notes && <ListText>{e.notes}</ListText>}
          </ListRow>
        );
      })}
    </List>
  );
}
