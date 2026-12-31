import { formatDate } from '../../lib/format';
import { type BuildComparison, describeGain, describeRun, SEGMENT_LABELS } from '../../lib/performance';
import { Section } from '../Section';

/** Of the row; the rest is for the time next to the bar. */
const LONGEST_BAR = 62;

/** What the last build has brought: the best times before and after it. */
export function BuildSection({ title = 'Umbau', comparison: { before, after, runs } }: { title?: string; comparison: BuildComparison }) {
  return (
    <Section
      title={title}
      lead={
        <>
          <strong>
            V{after.number} {after.label}
          </strong>
          {after.since && ` seit ${formatDate(after.since)}`}, im Vergleich zu V{before.number} {before.label}:
        </>
      }
    >
      <ul className="gains">
        {runs.map(({ segment, before: from, after: to }) => {
          const longest = Math.max(from.seconds, to.seconds);
          return (
            <li key={segment} className="gain">
              <span>{SEGMENT_LABELS[segment]}</span>
              <span className="gain__bars">
                {[
                  { run: from, version: before, color: 'cost--fixed' },
                  { run: to, version: after, color: 'cost--parts' },
                ].map(({ run, version, color }) => (
                  <span key={version.id}>
                    <i className={color} style={{ width: `${(run.seconds / longest) * LONGEST_BAR}%` }} />
                    {describeRun(run)} V{version.number}
                  </span>
                ))}
              </span>
              <strong>{describeGain(from, to)}</strong>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
