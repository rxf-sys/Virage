import { backupAlert } from '@virage/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { countBackups, describeBackupTime } from '../../lib/backup';
import { queries } from '../../lib/queries';
import { StatusText } from '../StatusPill';

/** Foot of the sidebar: whether there is a fresh backup. Leads to the details in the settings. */
export function BackupState() {
  const { data } = useQuery(queries.backup());
  if (!data) return null;
  const { daily } = data;
  const alert = backupAlert(data);
  return (
    <Link to="/settings" className="backup-state">
      {alert ? (
        <>
          <StatusText status="alert" label={alert.title} />
          <span>{alert.text}</span>
        </>
      ) : daily?.newestAt ? (
        <span className="status">
          <span className="status__dot status__dot--online" />
          <span className="backup-state__lines">
            <span>Gesichert {describeBackupTime(daily.newestAt)}</span>
            <span>{countBackups(daily.count)}</span>
          </span>
        </span>
      ) : (
        <span className="status">
          <span className="status__dot" />
          {daily ? 'Noch keine Sicherung' : 'Tägliche Sicherung ist ausgeschaltet'}
        </span>
      )}
    </Link>
  );
}
