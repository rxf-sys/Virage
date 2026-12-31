import { Link } from 'react-router';
import { fileUrl } from '../../lib/api';
import { formatDate, formatKm } from '../../lib/format';
import { formatEuro } from '../../lib/money';
import { SERVICE_TYPE_LABELS, type ServiceEntry } from '../../lib/types';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { ActionMenu } from '../ActionMenu';
import { List, ListRow, ListText, ListValue, useLimit } from '../List';
import { Table } from '../Table';
import { VehicleLabel } from '../VehicleLabel';

interface ServiceListProps {
  entries: ServiceEntry[];
  /** For lists across all vehicles. */
  showVehicle?: boolean;
  limit?: number;
  busy?: boolean;
  onDelete?: (entry: ServiceEntry) => void;
}

const plain = (text: string) => text.toLowerCase().replaceAll(' ', '');

/** Only where the title does not already say it. */
const typeOf = ({ type, title }: ServiceEntry) => {
  const label = SERVICE_TYPE_LABELS[type];
  return plain(title).includes(plain(label)) ? null : label;
};

const priceOf = ({ costCents }: ServiceEntry) => (costCents === null ? '–' : formatEuro(costCents));
const mileageOf = ({ mileageKm }: ServiceEntry) => (mileageKm === null ? null : formatKm(mileageKm));

/** What was done, newest first: a table, or a list where there is no room for one. */
export function ServiceList({ entries, showVehicle = false, limit = 8, busy, onDelete }: ServiceListProps) {
  const compact = useCompactLayout();
  const { shown, more } = useLimit(entries, limit);

  const vehicleOf = (entry: ServiceEntry) =>
    showVehicle && entry.vehicleLabel && (
      <Link to={`/vehicles/${entry.vehicleId}`}>
        <VehicleLabel entry={entry} />
      </Link>
    );
  const receiptOf = ({ fileId }: ServiceEntry) =>
    fileId && (
      <a href={fileUrl(fileId)} target="_blank" rel="noreferrer">
        Beleg
      </a>
    );
  const menuOf = (entry: ServiceEntry) =>
    onDelete && (
      <ActionMenu
        label={`Aktionen für ${entry.title}`}
        disabled={busy}
        items={[
          {
            label: 'Löschen',
            onAction: () => onDelete(entry),
            confirm: { title: 'Eintrag löschen?', text: `„${entry.title}“ vom ${formatDate(entry.date)} wird endgültig gelöscht.` },
          },
        ]}
      />
    );

  if (compact) {
    return (
      <>
        <List ordered>
          {shown.map((entry) => (
            <ListRow
              key={entry.id}
              overline={vehicleOf(entry)}
              title={entry.title}
              trailing={<ListValue>{priceOf(entry)}</ListValue>}
              actions={menuOf(entry)}
            >
              <ListText>
                {[formatDate(entry.date), typeOf(entry), mileageOf(entry), entry.workshop].filter(Boolean).join(' · ')}
                {entry.fileId && <> · {receiptOf(entry)}</>}
              </ListText>
              {entry.notes && <ListText>{entry.notes}</ListText>}
            </ListRow>
          ))}
        </List>
        {more}
      </>
    );
  }

  return (
    <>
      <Table label="Wartungen">
        <thead>
          <tr>
            {showVehicle && <th scope="col">Fahrzeug</th>}
            <th scope="col">Arbeit</th>
            <th scope="col">Datum</th>
            <th scope="col" className="num">
              Kilometerstand
            </th>
            <th scope="col">Werkstatt</th>
            <th scope="col" className="num">
              Kosten
            </th>
            {onDelete && (
              <th scope="col" className="table__actions">
                <span className="visually-hidden">Aktionen</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((entry) => {
            const details = [typeOf(entry), entry.notes].filter(Boolean).join(' · ');
            return (
              <tr key={entry.id}>
                {showVehicle && <td className="table__note">{vehicleOf(entry)}</td>}
                <td className="table__title">
                  {entry.title}
                  {(details || entry.fileId) && (
                    <span className="table__line">
                      {details}
                      {details && entry.fileId && ' · '}
                      {receiptOf(entry)}
                    </span>
                  )}
                </td>
                <td className="table__date">{formatDate(entry.date)}</td>
                <td className="num">{mileageOf(entry) ?? '–'}</td>
                <td className="table__note">{entry.workshop}</td>
                <td className="num">{priceOf(entry)}</td>
                {onDelete && <td className="table__actions">{menuOf(entry)}</td>}
              </tr>
            );
          })}
        </tbody>
      </Table>
      {more}
    </>
  );
}
