import { FRAME_PID_BY_CODE, MONITOR_LABELS } from '../../lib/obd/diagnostics';
import { describeMonitorTest } from '../../lib/obd/monitorTests';
import type { FaultScan } from '../../lib/types';
import { List, ListRow, ListText, ListValue } from '../List';
import { Metrics } from '../Metrics';
import { StatusText } from '../StatusPill';

type Details = Pick<FaultScan, 'readiness' | 'freezeFrame' | 'monitorTests'>;

export const hasDetails = ({ readiness, freezeFrame, monitorTests }: Details) => readiness !== null || freezeFrame !== null || monitorTests !== null;

const RESULT_LABELS = { failed: 'Nicht bestanden', open: 'Noch offen', passed: 'Bestanden' };
const RESULT_ORDER = Object.keys(RESULT_LABELS);

const valueFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** What the engine control unit tells besides the codes: self tests, the moment of the first fault, measured results. */
export function FaultDetails({ report: { readiness, freezeFrame, monitorTests } }: { report: Details }) {
  const open = readiness?.monitors.filter((m) => !m.complete) ?? [];
  const tests = monitorTests
    ?.map((test) => ({ key: `${test.monitor}-${test.test}`, ...describeMonitorTest(test) }))
    .sort((a, b) => RESULT_ORDER.indexOf(a.result) - RESULT_ORDER.indexOf(b.result));

  return (
    <div className="fault-details">
      {readiness && (
        <section>
          <h3 className="section__subtitle">Bereitschaftstests</h3>
          <p>
            {open.length === 0
              ? `Alle ${readiness.monitors.length} abgeschlossen.`
              : `${readiness.monitors.length - open.length} von ${readiness.monitors.length} abgeschlossen. Offen: ${open.map((m) => MONITOR_LABELS[m.id] ?? m.id).join(', ')}.`}
          </p>
        </section>
      )}
      {freezeFrame && (
        <section>
          <h3 className="section__subtitle">Werte beim Auftreten von {freezeFrame.code}</h3>
          <Metrics
            items={freezeFrame.values.map(({ pid, value }) => {
              const definition = FRAME_PID_BY_CODE.get(pid);
              return { label: definition?.name ?? `PID ${pid}`, value: `${valueFormat.format(value)} ${definition?.unit ?? ''}` };
            })}
          />
        </section>
      )}
      {tests && tests.length > 0 && (
        <section>
          <h3 className="section__subtitle">Abgastests</h3>
          <List label="Abgastests" limit={5}>
            {tests.map(({ key, monitor, test, value, limits, result }) => (
              <ListRow
                key={key}
                title={monitor}
                trailing={
                  <>
                    <ListText>{result === 'failed' ? <StatusText status="alert" label={RESULT_LABELS[result]} /> : RESULT_LABELS[result]}</ListText>
                    {result !== 'open' && <ListValue>{value}</ListValue>}
                  </>
                }
              >
                <ListText>{result === 'open' ? test : `${test} · ${limits}`}</ListText>
              </ListRow>
            ))}
          </List>
        </section>
      )}
    </div>
  );
}
