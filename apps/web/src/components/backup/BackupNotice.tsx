import { backupAlert } from '@virage/shared';
import { useQuery } from '@tanstack/react-query';
import { queries } from '../../lib/queries';
import { StatusText } from '../StatusPill';

/** On the first page while backups fail, because phones have no sidebar that would show it. */
export function BackupNotice() {
  const { data } = useQuery(queries.backup());
  const alert = data && backupAlert(data);
  if (!alert) return null;
  return (
    <div className="notice notice--error backup-notice" role="status">
      <StatusText status="alert" label={alert.title} />
      <span>{alert.text}</span>
    </div>
  );
}
