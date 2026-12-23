import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { describeScan, diffUnits, scanTitle } from '../../lib/codings';
import { queries } from '../../lib/queries';
import { CodingScanForm } from '../codings/CodingScanForm';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { SheetButton } from '../Sheet';

/** Data tab: VCDS Auto-Scans and what has changed from one to the next. */
export function VehicleCodings({ vehicleId }: { vehicleId: string }) {
  const scans = useQuery(queries.vehicleCodingScans(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const list = scans.data ?? [];

  async function upload(files: File[], versionId: string | undefined) {
    for (const file of files) await api.uploadCodingScan(vehicleId, file, versionId);
  }

  function changesSince(index: number) {
    const previous = list[index + 1];
    if (!previous) return 'Erster Scan';
    const count = diffUnits(previous.units, list[index]!.units).length;
    if (count === 0) return 'Keine Änderungen seit dem vorigen Scan';
    return `${count === 1 ? 'Ein Steuergerät' : `${count} Steuergeräte`} geändert seit dem vorigen Scan`;
  }

  return (
    <Section
      title="Codierungen"
      query={scans}
      actions={
        <SheetButton label="Auto-Scan hochladen">
          <CodingScanForm versions={versions.data ?? []} onSubmit={upload} />
        </SheetButton>
      }
    >
      {scans.data && list.length === 0 && (
        <EmptyNote icon="versions">Noch keine Auto-Scans. Speichere in VCDS das Protokoll eines Auto-Scans und lade die Textdatei vor und nach jeder Codierung hoch.</EmptyNote>
      )}
      {list.length > 0 && (
        <List label="Auto-Scans" limit={5}>
          {list.map((scan, index) => (
            <ListRow key={scan.id} to={`/vehicles/${vehicleId}/codings/${scan.id}`} title={scanTitle(scan)}>
              <ListText>{describeScan(scan, versions.data)}</ListText>
              <ListText>{changesSince(index)}</ListText>
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
