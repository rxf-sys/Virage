import { describeBackupFailure } from '@virage/shared';
import { useQuery } from '@tanstack/react-query';
import { countBackups, describeBackupTime } from '../../lib/backup';
import { queries } from '../../lib/queries';
import type { BackupFolder, BackupStatus } from '../../lib/types';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { StatusPill } from '../StatusPill';

const TITLES: Record<keyof BackupStatus, string> = { daily: 'Tägliche Sicherung', copy: 'Kopie im zweiten Ordner' };

function FolderRow({ kind, folder, warning }: { kind: keyof BackupStatus; folder: BackupFolder; warning?: string }) {
  const { newestAt, count } = folder;
  const failure = describeBackupFailure(kind, folder);
  const pill = failure ? (
    <StatusPill status="alert" label="Fehlgeschlagen" />
  ) : newestAt ? (
    <StatusPill status={warning ? 'warning' : 'ok'} label={warning ? 'Prüfen' : 'Aktuell'} />
  ) : (
    <StatusPill status="unknown" label="Offen" />
  );
  return (
    <ListRow title={TITLES[kind]} trailing={pill}>
      <ListText>{failure ?? (newestAt ? `Zuletzt ${describeBackupTime(newestAt)} · ${countBackups(count)}` : 'Bisher gibt es keine.')}</ListText>
      {warning && !failure && <ListText>{warning}</ListText>}
    </ListRow>
  );
}

/** How the automatic backups are doing, in the settings. */
export function BackupSection() {
  const status = useQuery(queries.backup());
  const { daily, copy } = status.data ?? {};
  return (
    <Section title="Sicherung" query={status}>
      {daily === null && <p className="muted">Die tägliche Sicherung ist auf dem Server ausgeschaltet.</p>}
      {daily && (
        <List label="Automatische Sicherungen">
          <FolderRow key="daily" kind="daily" folder={daily} />
          {copy ? (
            <FolderRow
              key="copy"
              kind="copy"
              folder={copy}
              warning={copy.newestAt && copy.sameDisk ? 'Liegt auf derselben Platte wie die Sicherungen. Ist das Netzlaufwerk eingebunden?' : undefined}
            />
          ) : (
            <ListRow key="copy" title={TITLES.copy}>
              <ListText>Schützt, wenn die Platte des Servers ausfällt. Auf dem Server mit BACKUP_COPY_DIR einschalten, am besten auf einem NAS.</ListText>
            </ListRow>
          )}
        </List>
      )}
    </Section>
  );
}
