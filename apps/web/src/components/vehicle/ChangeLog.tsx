import { api } from '../../lib/api';
import { changeDetails, describeChange } from '../../lib/describe';
import { formatDate } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';

const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

interface ChangeLogProps {
  vehicleId: string;
  /** Bump to reload after changes made elsewhere on the page. */
  refreshKey: number;
}

export function ChangeLog({ vehicleId, refreshKey }: ChangeLogProps) {
  const changes = useAsync(() => api.listChanges(vehicleId), [vehicleId, refreshKey]);
  const list = changes.data ?? [];
  return (
    <section className="card section" aria-labelledby="log-heading">
      <div className="section__header">
        <h2 id="log-heading">Verlauf</h2>
      </div>
      {changes.error && <ErrorNotice error={changes.error} onRetry={changes.reload} />}
      {changes.data && list.length === 0 && <p className="muted">Noch keine Änderungen.</p>}
      {list.length > 0 && (
        <ol className="timeline">
          {list.map((change) => {
            const details = changeDetails(change);
            return (
              <li key={change.id} className={`timeline__item timeline__item--${change.entity}`}>
                <span className="timeline__when">
                  {formatDate(change.createdAt)} {time.format(new Date(change.createdAt))}
                </span>
                <span className="timeline__what">{describeChange(change)}</span>
                {details.length > 0 && (
                  <ul className="timeline__details">
                    {details.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
