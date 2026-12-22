import { Link } from 'react-router';
import { api } from '../../lib/api';
import { bestByVersion, formatRunTime, PRECISE_GAP_S, SEGMENTS, segmentLabel } from '../../lib/performance';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { TableWrap } from '../TableWrap';

/** Measuring logs tab: best acceleration times per build version. */
export function VehiclePerformance({ vehicleId, refreshKey }: { vehicleId: string; refreshKey?: number }) {
  const performance = useAsync(() => api.vehiclePerformance(vehicleId), [vehicleId, refreshKey]);
  const versions = useAsync(() => api.listVersions(vehicleId), [vehicleId]);
  const groups = performance.data ? bestByVersion(performance.data) : [];
  const versionLabel = (id: string | null) => {
    if (!id) return 'Ohne Version';
    const v = versions.data?.find((x) => x.id === id);
    return v ? `V${v.number} · ${v.label}` : 'Version';
  };

  return (
    <section className="card section" aria-labelledby="perf-heading">
      <div className="section__header">
        <h2 id="perf-heading">Leistungsmessung</h2>
      </div>
      {performance.error && <ErrorNotice error={performance.error} onRetry={performance.reload} />}
      {performance.data && groups.length === 0 && (
        <p className="muted">Noch keine Beschleunigung gefunden. Messfahrten mit Geschwindigkeitskanal werden automatisch ausgewertet.</p>
      )}
      {groups.length > 0 && (
        <TableWrap label="Bestzeiten je Version">
          <table className="perf-table">
            <thead>
              <tr>
                <th scope="col">Version</th>
                {SEGMENTS.map(([from, to]) => (
                  <th key={from} scope="col">
                    {segmentLabel(from, to)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.versionId ?? 'none'}>
                  <th scope="row">{versionLabel(group.versionId)}</th>
                  {SEGMENTS.map(([from, to]) => {
                    const best = group.best[`${from}-${to}`];
                    return (
                      <td key={from}>
                        {best ? (
                          <Link to={`/logs/${best.logId}`} title={best.logTitle}>
                            {formatRunTime(best.run.seconds)}
                            {best.run.maxGapS > PRECISE_GAP_S && ' (grob)'}
                          </Link>
                        ) : (
                          '–'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </section>
  );
}
