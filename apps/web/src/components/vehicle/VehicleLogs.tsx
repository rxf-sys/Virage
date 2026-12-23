import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import { channelLabel, versionLabel } from '../../lib/logs';
import { formatDate } from '../../lib/format';
import { formatSeconds } from '../../lib/chart';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { LogForm } from '../logs/LogForm';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

export function VehicleLogs({ vehicleId }: { vehicleId: string }) {
  const logs = useQuery(queries.vehicleLogs(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));

  async function upload(files: File[], versionId: string | undefined) {
    for (const file of files) await api.uploadLog(vehicleId, file, { versionId });
  }

  return (
    <Section
      title="Messfahrten"
      query={logs}
      actions={
        <SheetButton label="Messfahrt hochladen">
          <LogForm versions={versions.data ?? []} onSubmit={upload} />
        </SheetButton>
      }
    >
      {logs.data?.length === 0 && (
        <EmptyNote icon="live">
          Noch keine Messfahrten. Zeichne in VCDS unter „Erweiterte Messwerte“ mit „Aufzeichnen“ auf und lade die CSV-Datei hier hoch.
        </EmptyNote>
      )}
      {logs.data && logs.data.length > 0 && (
        <List limit={8}>
          {logs.data.map((log) => (
            <ListRow key={log.id} to={`/logs/${log.id}`} title={log.title}>
              <ListText>
                {[
                  log.recordedAt ? formatDate(log.recordedAt) : null,
                  formatSeconds(log.durationS),
                  `${log.channels.length} Messwerte`,
                  versionLabel(versions.data, log.versionId),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ListText>
              <ListText>{log.channels.slice(0, 4).map(channelLabel).join(', ')}</ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
