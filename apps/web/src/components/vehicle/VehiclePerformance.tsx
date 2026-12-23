import { PERFORMANCE_SEGMENTS } from '@virage/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { queries } from '../../lib/queries';
import { bestByVersion, formatRunTime, PRECISE_GAP_S, SEGMENT_LABELS } from '../../lib/performance';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { Table } from '../Table';

/** Data tab: best acceleration times per build version. */
export function VehiclePerformance({ vehicleId }: { vehicleId: string }) {
  const performance = useQuery(queries.vehiclePerformance(vehicleId));
  const versions = useQuery(queries.vehicleVersions(vehicleId));
  const groups = performance.data ? bestByVersion(performance.data) : [];
  const versionLabel = (id: string | null) => {
    if (!id) return 'Ohne Version';
    const v = versions.data?.find((x) => x.id === id);
    return v ? `V${v.number} · ${v.label}` : 'Version';
  };

  return (
    <Section title="Leistungsmessung" query={performance}>
      {performance.data && groups.length === 0 && (
        <EmptyNote icon="timer">Noch keine Beschleunigung gefunden. Messfahrten mit Geschwindigkeitskanal werden automatisch ausgewertet.</EmptyNote>
      )}
      {groups.length > 0 && (
        <Table label="Bestzeiten je Version">
            <thead>
              <tr>
                <th scope="col">Version</th>
                {PERFORMANCE_SEGMENTS.map(({ id }) => (
                  <th key={id} scope="col" className="num">
                    {SEGMENT_LABELS[id]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.versionId ?? 'none'}>
                  <th scope="row">{versionLabel(group.versionId)}</th>
                  {PERFORMANCE_SEGMENTS.map(({ id }) => {
                    const best = group.best[id];
                    return (
                      <td key={id} className="num">
                        {best ? (
                          <Link to={`/logs/${best.logId}`} title={best.logTitle}>
                            {formatRunTime(best.run.seconds)}
                            {best.run.maxGapS > PRECISE_GAP_S && ' (grob)'}
                          </Link>
                        ) : (
                          '–'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
        </Table>
      )}
    </Section>
  );
}
