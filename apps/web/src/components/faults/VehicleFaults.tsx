import { useQuery } from '@tanstack/react-query';
import { queries } from '../../lib/queries';
import { formatDate } from '../../lib/format';
import { ErrorNotice } from '../ErrorNotice';
import { List, ListRow, ListText } from '../List';
import { FaultCodeList } from './FaultCodeList';

/** Vehicle page: history of fault memory read-outs and clears from the live page. */
export function VehicleFaults({ vehicleId }: { vehicleId: string }) {
  const scans = useQuery(queries.vehicleFaultScans(vehicleId));
  return (
    <section className="card section" aria-labelledby="fault-history-heading">
      <div className="section__header">
        <h2 id="fault-history-heading">Fehlerspeicher</h2>
      </div>
      {scans.error && <ErrorNotice error={scans.error} onRetry={scans.refetch} />}
      {scans.data?.length === 0 && <p className="muted">Noch nicht ausgelesen. Das geht unter Live-Daten mit verbundenem Adapter.</p>}
      {scans.data && scans.data.length > 0 && (
        <List ordered>
          {scans.data.map((scan) => (
            <ListRow key={scan.id} title={`${formatDate(scan.createdAt)} ${scan.createdAt.slice(11, 16)}`}>
              {scan.action === 'clear' ? (
                <ListText>Fehlerspeicher gelöscht</ListText>
              ) : (
                <FaultCodeList stored={scan.stored} pending={scan.pending} />
              )}
            </ListRow>
          ))}
        </List>
      )}
    </section>
  );
}
