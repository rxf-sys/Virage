import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { queries } from '../../lib/queries';
import { type Recording, recordingsOf } from '../../lib/recordings';
import { describeMileage, describePlace } from '../../lib/timeline';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { ActionMenu } from '../ActionMenu';
import { CodingScanForm } from '../codings/CodingScanForm';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText, useLimit } from '../List';
import { LogForm } from '../logs/LogForm';
import { QueryError } from '../QueryError';
import { Section } from '../Section';
import { Sheet, SheetButton } from '../Sheet';
import { Table } from '../Table';

/** Data tab: measuring logs, and VCDS Auto-Scans with what has changed from one to the next. */
export function VehicleRecordings({ vehicleId }: { vehicleId: string }) {
  const logs = useQuery(queries.vehicleLogs(vehicleId));
  const scans = useQuery(queries.vehicleCodingScans(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const timeline = useQuery(queries.vehicleTimeline(vehicleId));
  const [addingScan, setAddingScan] = useState(false);
  const known = logs.data && scans.data;
  const recordings = known ? recordingsOf({ logs: logs.data, scans: scans.data, versions: versions.data ?? [], timeline: timeline.data }) : [];

  async function uploadLogs(files: File[], versionId: string | undefined) {
    for (const file of files) await api.uploadLog(vehicleId, file, { versionId });
  }

  async function uploadScans(files: File[], versionId: string | undefined) {
    for (const file of files) await api.uploadCodingScan(vehicleId, file, versionId);
  }

  return (
    <Section
      title="Messfahrten und Codierungen"
      query={logs}
      actions={
        <>
          <SheetButton label="Messfahrt hochladen">
            <LogForm versions={versions.data ?? []} onSubmit={uploadLogs} />
          </SheetButton>
          <ActionMenu label="Weitere Aktionen zu Messfahrten und Codierungen" items={[{ label: 'Auto-Scan hochladen', onAction: () => setAddingScan(true) }]} />
        </>
      }
    >
      <Sheet title="Auto-Scan hochladen" isOpen={addingScan} onOpenChange={setAddingScan}>
        <CodingScanForm versions={versions.data ?? []} onSubmit={uploadScans} />
      </Sheet>
      <QueryError query={scans} />
      {known && recordings.length === 0 && (
        <EmptyNote icon="live">
          Noch keine Messfahrten und Auto-Scans. Zeichne in VCDS unter „Erweiterte Messwerte“ mit „Aufzeichnen“ auf und lade die CSV-Datei hier hoch. Das Protokoll eines
          Auto-Scans vor und nach jeder Codierung zeigt, was sich geändert hat.
        </EmptyNote>
      )}
      {recordings.length > 0 && <RecordingList recordings={recordings} />}
    </Section>
  );
}

function RecordingList({ recordings }: { recordings: Recording[] }) {
  const compact = useCompactLayout();
  const { shown, more } = useLimit(recordings, 8);

  if (compact) {
    return (
      <>
        <List ordered>
          {shown.map((recording) => (
            <ListRow key={recording.path} to={recording.path} title={recording.title}>
              <ListText>{describePlace(recording)}</ListText>
              <ListText>{recording.details}</ListText>
            </ListRow>
          ))}
        </List>
        {more}
      </>
    );
  }

  return (
    <>
      <Table label="Messfahrten und Codierungen">
        <thead>
          <tr>
            <th scope="col">Eintrag</th>
            <th scope="col">Datum</th>
            <th scope="col" className="num">
              Kilometerstand
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((recording) => (
            <tr key={recording.path}>
              <td className="table__title">
                <Link to={recording.path}>{recording.title}</Link>
                <span className="table__line">{recording.details}</span>
              </td>
              <td className="table__date">{formatDate(recording.date)}</td>
              <td className="num">{describeMileage(recording) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {more}
    </>
  );
}
