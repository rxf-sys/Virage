import { formatSeconds } from '../../lib/chart';
import { formatRunTime, PRECISE_GAP_S, SEGMENT_LABELS } from '../../lib/performance';
import type { PerformanceRun } from '../../lib/types';
import { Metrics } from '../Metrics';
import { Section } from '../Section';

/** Log page: acceleration runs found on the speed channel. */
export function PerformancePanel({ runs }: { runs: PerformanceRun[] }) {
  if (runs.length === 0) return null;
  return (
    <Section title="Leistungsmessung">
      <Metrics
        items={runs.map((run) => ({
          label: SEGMENT_LABELS[run.segment],
          value: formatRunTime(run.seconds),
          note: `${run.segment === 'quarter-mile' ? `mit ${Math.round(run.endKmh)} km/h · ` : ''}ab ${formatSeconds(run.startT)}${run.maxGapS > PRECISE_GAP_S ? ` · grob, Messwerte nur alle ${formatSeconds(run.maxGapS)}` : ''}`,
        }))}
      />
      <p className="muted">Aus dem Geschwindigkeitskanal, ab 1 km/h gemessen und zwischen den Messpunkten interpoliert.</p>
    </Section>
  );
}
