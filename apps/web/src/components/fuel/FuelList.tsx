import { formatDate, formatNumber } from '../../lib/format';
import { formatConsumption, formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { formatEuro } from '../../lib/money';
import type { FuelEntry, FuelInterval } from '../../lib/types';
import { ActionMenu } from '../ActionMenu';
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
    <List ordered limit={5}>
      {entries.map((e) => {
        const interval = byEntry.get(e.id);
        return (
          <ListRow
            key={e.id}
            title={
              <>
                {formatLitres(e.volumeMl)}
                {!e.fullTank && ' · Teilbetankung'}
              </>
            }
            trailing={
              <>
                <ListText>{formatPricePerLitre(e.totalCents / (e.volumeMl / 1000))}</ListText>
                <ListValue>{formatEuro(e.totalCents)}</ListValue>
              </>
            }
            actions={
              onDelete && (
                <ActionMenu
                  label={`Aktionen für die Tankfüllung vom ${formatDate(e.date)}`}
                  disabled={busy}
                  items={[
                    {
                      label: 'Löschen',
                      onAction: () => onDelete(e),
                      confirm: {
                        title: 'Tankfüllung löschen?',
                        text: `Die Tankfüllung vom ${formatDate(e.date)} über ${formatLitres(e.volumeMl)} wird endgültig gelöscht. Der Verbrauch wird neu berechnet.`,
                      },
                    },
                  ]}
                />
              )
            }
          >
            <ListText>
              {[
                formatDate(e.date),
                `${formatNumber(e.mileageKm)} km`,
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
