import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import { channelLabel, versionLabel } from '../../lib/logs';
import { formatDate } from '../../lib/format';
import { formatSeconds } from '../../lib/chart';
import { ErrorNotice } from '../ErrorNotice';
import { FilePicker } from '../FilePicker';

export function VehicleLogs({ vehicleId }: { vehicleId: string }) {
  const logs = useQuery(queries.vehicleLogs(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const [versionId, setVersionId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();

  async function upload(files: File[]) {
    setBusy(true);
    setError(undefined);
    try {
      for (const file of files) await api.uploadLog(vehicleId, file, { versionId: versionId || undefined });
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card section" aria-labelledby="logs-heading">
      <div className="section__header">
        <h2 id="logs-heading">Messfahrten</h2>
        <div className="actions">
          {(versions.data?.length ?? 0) > 0 && (
            <label className="select">
              <span className="visually-hidden">Version der Messfahrt</span>
              <select value={versionId} onChange={(e) => setVersionId(e.target.value)}>
                <option value="">Ohne Version</option>
                {versions.data?.map((v) => (
                  <option key={v.id} value={v.id}>
                    V{v.number} · {v.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <FilePicker label="VCDS-Log hochladen" accept=".csv,text/csv" multiple disabled={busy} onFiles={upload} />
        </div>
      </div>
      {error && <ErrorNotice error={error} />}
      {logs.error && <ErrorNotice error={logs.error} onRetry={logs.refetch} />}
      {logs.data?.length === 0 && (
        <p className="muted">
          Noch keine Messfahrten. Zeichne in VCDS unter „Erweiterte Messwerte“ mit „Aufzeichnen“ auf und lade die CSV-Datei hier hoch.
        </p>
      )}
      {logs.data && logs.data.length > 0 && (
        <ul className="log-list">
          {logs.data.map((log) => (
            <li key={log.id}>
              <Link to={`/logs/${log.id}`} className="log-item">
                <span className="log-item__title">{log.title}</span>
                <span className="log-item__meta">
                  {[
                    log.recordedAt ? formatDate(log.recordedAt) : null,
                    formatSeconds(log.durationS),
                    `${log.channels.length} Messwerte`,
                    versionLabel(versions.data, log.versionId),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="log-item__channels">{log.channels.slice(0, 4).map(channelLabel).join(', ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
