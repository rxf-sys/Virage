import { useQuery } from '@tanstack/react-query';
import { formatDateTime } from '../../lib/format';
import { queries } from '../../lib/queries';
import type { FaultScan } from '../../lib/types';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { Table } from '../Table';
import { codesOf, FaultCodeList, FaultMeaning } from './FaultCodeList';
import { FaultDetails, hasDetails } from './FaultDetails';

/** Data tab: what the fault memory held when it was last read, and below it what was read and cleared before. */
export function VehicleFaults({ vehicleId }: { vehicleId: string }) {
  const compact = useCompactLayout();
  const scans = useQuery(queries.vehicleFaultScans(vehicleId));
  const all = scans.data ?? [];
  const last = all.find(({ action }) => action === 'read') ?? all[0];
  const earlier = all.filter((scan) => scan !== last);

  return (
    <Section title="Fehlercodes" lead={last && describe(last, last !== all[0])} query={scans}>
      {scans.data?.length === 0 && <EmptyNote icon="faults">Noch nicht ausgelesen. Das geht unter Live-Daten mit verbundenem Adapter.</EmptyNote>}
      {last?.action === 'read' && <ReadOut scan={last} asTable={!compact} />}
      {earlier.length > 0 && (
        <details className="disclosure">
          <summary>Verlauf ({earlier.length})</summary>
          <List ordered limit={5}>
            {earlier.map((scan) => (
              <ListRow key={scan.id} title={formatDateTime(scan.createdAt)}>
                {scan.action === 'clear' ? <ListText>Fehlerspeicher gelöscht</ListText> : <ReadOut scan={scan} />}
              </ListRow>
            ))}
          </List>
        </details>
      )}
    </Section>
  );
}

function describe({ action, createdAt }: FaultScan, clearedSince: boolean): string {
  const when = formatDateTime(createdAt);
  if (action === 'clear') return `Gelöscht am ${when}.`;
  return `Gelesen am ${when}${clearedSince ? ', danach gelöscht' : ''}.`;
}

function ReadOut({ scan, asTable = false }: { scan: FaultScan; asTable?: boolean }) {
  const codes = codesOf(scan);
  return (
    <>
      {asTable && codes.length > 0 ? (
        <Table label="Fehlercodes">
          <thead>
            <tr>
              <th scope="col">Code</th>
              <th scope="col">Bedeutung</th>
              <th scope="col">Speicher</th>
            </tr>
          </thead>
          <tbody>
            {codes.map(({ code, pending }) => (
              <tr key={code}>
                <td className="table__title">{code}</td>
                <td>
                  <FaultMeaning code={code} />
                </td>
                <td className="table__note">{pending ? 'Sporadisch' : 'Gespeichert'}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <FaultCodeList stored={scan.stored} pending={scan.pending} />
      )}
      {hasDetails(scan) && (
        <details className="disclosure">
          <summary>Prüfungen und Messwerte</summary>
          <FaultDetails report={scan} />
        </details>
      )}
    </>
  );
}
