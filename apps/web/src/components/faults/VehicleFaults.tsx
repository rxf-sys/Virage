import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { FaultCodeList } from './FaultCodeList';

/** Vehicle page: history of fault memory read-outs and clears from the live page. */
export function VehicleFaults({ vehicleId }: { vehicleId: string }) {
  const scans = useAsync(() => api.listFaultScans(vehicleId), [vehicleId]);
  return (
    <section className="card section" aria-labelledby="fault-history-heading">
      <div className="section__header">
        <h2 id="fault-history-heading">Fehlerspeicher</h2>
      </div>
      {scans.error && <ErrorNotice error={scans.error} onRetry={scans.reload} />}
      {scans.data?.length === 0 && <p className="muted">Noch nicht ausgelesen. Das geht unter Live-Daten mit verbundenem Adapter.</p>}
      {scans.data && scans.data.length > 0 && (
        <ol className="fault-history">
          {scans.data.map((scan) => (
            <li key={scan.id} className="fault-history__entry">
              <span className="fault-history__date">
                {formatDate(scan.createdAt)} {scan.createdAt.slice(11, 16)}
              </span>
              {scan.action === 'clear' ? (
                <span className="fault-history__cleared">Fehlerspeicher gelöscht</span>
              ) : (
                <FaultCodeList stored={scan.stored} pending={scan.pending} />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
