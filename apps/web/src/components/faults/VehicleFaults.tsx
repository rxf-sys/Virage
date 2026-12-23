import { useQuery } from '@tanstack/react-query';
import { queries } from '../../lib/queries';
import { formatDate } from '../../lib/format';
import { EmptyNote } from '../EmptyState';
import { List, ListRow, ListText } from '../List';
import { Section } from '../Section';
import { FaultCodeList } from './FaultCodeList';
import { FaultDetails, hasDetails } from './FaultDetails';

/** Vehicle page: history of fault memory read-outs and clears from the live page. */
export function VehicleFaults({ vehicleId }: { vehicleId: string }) {
  const scans = useQuery(queries.vehicleFaultScans(vehicleId));
  return (
    <Section title="Fehlerspeicher" query={scans}>
      {scans.data?.length === 0 && <EmptyNote icon="faults">Noch nicht ausgelesen. Das geht unter Live-Daten mit verbundenem Adapter.</EmptyNote>}
      {scans.data && scans.data.length > 0 && (
        <List ordered limit={3}>
          {scans.data.map((scan) => (
            <ListRow key={scan.id} title={`${formatDate(scan.createdAt)} ${scan.createdAt.slice(11, 16)}`}>
              {scan.action === 'clear' ? (
                <ListText>Fehlerspeicher gelöscht</ListText>
              ) : (
                <>
                  <FaultCodeList stored={scan.stored} pending={scan.pending} />
                  {hasDetails(scan) && (
                    <details className="disclosure">
                      <summary>Prüfungen und Messwerte</summary>
                      <FaultDetails report={scan} />
                    </details>
                  )}
                </>
              )}
            </ListRow>
          ))}
        </List>
      )}
    </Section>
  );
}
