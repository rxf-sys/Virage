import { formatSeconds } from '../../lib/chart';
import { formatRunTime, PRECISE_GAP_S, segmentLabel } from '../../lib/performance';
import type { PerformanceRun } from '../../lib/types';

/** Log page: acceleration runs found on the speed channel. */
export function PerformancePanel({ runs }: { runs: PerformanceRun[] }) {
  if (runs.length === 0) return null;
  return (
    <section className="card section" aria-labelledby="performance-heading">
      <div className="section__header">
        <h2 id="performance-heading">Leistungsmessung</h2>
      </div>
      <ul className="perf-runs">
        {runs.map((run) => (
          <li key={`${run.from}-${run.to}-${run.startT}`} className="perf-run">
            <span className="perf-run__segment">{segmentLabel(run.from, run.to)}</span>
            <strong className="perf-run__time">{formatRunTime(run.seconds)}</strong>
            <span className="perf-run__meta">
              ab {formatSeconds(run.startT)}
              {run.maxGapS > PRECISE_GAP_S && ` · grob, Messwerte nur alle ${formatSeconds(run.maxGapS)}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted">Aus dem Geschwindigkeitskanal, ab 1 km/h gemessen und zwischen den Messpunkten interpoliert.</p>
    </section>
  );
}
