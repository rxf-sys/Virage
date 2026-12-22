import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { type ChartSeries, LogChart } from '../components/logs/LogChart';
import { PerformancePanel } from '../components/logs/PerformancePanel';
import { PageHeader } from '../components/PageHeader';
import { TableWrap } from '../components/TableWrap';
import { api } from '../lib/api';
import { formatSeconds, formatValue } from '../lib/chart';
import { formatDate, formatNumber } from '../lib/format';
import { channelLabel, LOG_COLORS, matchChannel, versionLabel } from '../lib/logs';
import type { LogDetail } from '../lib/types';
import { useAsync } from '../lib/useAsync';

const DEFAULT_CHANNELS = 3;
const MAX_CHANNELS = 6;

export function LogPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const log = useAsync(() => api.getLog(id), [id]);
  const vehicleId = log.data?.vehicleId ?? null;
  const siblings = useAsync(() => (vehicleId ? api.listLogs(vehicleId) : Promise.resolve([])), [vehicleId]);
  const versions = useAsync(() => (vehicleId ? api.listVersions(vehicleId) : Promise.resolve([])), [vehicleId]);
  const [params, setParams] = useSearchParams();
  const compareId = params.get('compare') ?? '';
  const setCompareId = (value: string) => setParams(value ? { compare: value } : {}, { replace: true });
  const compare = useAsync<LogDetail | null>(() => (compareId ? api.getLog(compareId) : Promise.resolve(null)), [compareId]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  if (log.error) {
    return (
      <div className="page">
        <ErrorNotice error={log.error} onRetry={log.reload} />
        <Link to="/">Zur Garage</Link>
      </div>
    );
  }
  if (!log.data) return <p className="muted">Lade Messfahrt …</p>;
  const l = log.data;
  const selected = picked ?? l.channels.slice(0, DEFAULT_CHANNELS).map((c) => c.id);
  const other = compare.data && compare.data.id !== l.id ? compare.data : null;
  const xMax = Math.max(l.durationS, other?.durationS ?? 0, 1);
  const thisVersion = versionLabel(versions.data, l.versionId);

  function toggle(channelId: string) {
    setPicked((current) => {
      const list = current ?? selected;
      if (list.includes(channelId)) return list.filter((c) => c !== channelId);
      return list.length >= MAX_CHANNELS ? list : [...list, channelId];
    });
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      log.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setBusy(false);
    }
  }

  async function deleteLog() {
    setBusy(true);
    try {
      await api.deleteLog(l.id);
      navigate(`/vehicles/${l.vehicleId}`);
    } catch (error) {
      setActionError(error instanceof Error ? error : new Error(String(error)));
      setBusy(false);
    }
  }

  const seriesLabel = (entry: LogDetail) => versionLabel(versions.data, entry.versionId) ?? entry.title;

  return (
    <div className="page">
      <PageHeader
        eyebrow={<Link to={`/vehicles/${l.vehicleId}`}>Messfahrt</Link>}
        title={l.title}
        description={[
          l.recordedAt ? formatDate(l.recordedAt) : null,
          formatSeconds(l.durationS),
          `${formatNumber(l.sampleCount)} Zeilen`,
          `${l.channels.length} Messwerte`,
          l.source,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <div className="actions">
            <a href={l.fileUrl} className="btn" download>
              CSV herunterladen
            </a>
            <button type="button" className="btn" onClick={() => setConfirmDelete(true)} disabled={busy}>
              Löschen
            </button>
          </div>
        }
      />

      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            className="notice notice--danger"
            role="alertdialog"
            aria-label="Messfahrt löschen"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <span>Messfahrt mit der Originaldatei endgültig löschen?</span>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                Abbrechen
              </button>
              <button type="button" className="btn btn--danger" onClick={deleteLog} disabled={busy}>
                Endgültig löschen
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {actionError && <ErrorNotice error={actionError} />}

      <section className="card log-controls" aria-label="Darstellung">
        <div className="log-controls__row">
          <label className="select">
            <span className="field__label">Version</span>
            <select
              value={l.versionId ?? ''}
              disabled={busy}
              onChange={(e) => run(() => api.updateLog(l.id, { versionId: e.target.value || null }))}
            >
              <option value="">Ohne Version</option>
              {versions.data?.map((v) => (
                <option key={v.id} value={v.id}>
                  V{v.number} · {v.label}
                </option>
              ))}
            </select>
          </label>
          <label className="select">
            <span className="field__label">Vergleichen mit</span>
            <select value={compareId} onChange={(e) => setCompareId(e.target.value)}>
              <option value="">Keine zweite Messfahrt</option>
              {siblings.data
                ?.filter((s) => s.id !== l.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                    {s.versionId ? ` (${versionLabel(versions.data, s.versionId) ?? ''})` : ''}
                  </option>
                ))}
            </select>
          </label>
          {other && (
            <div className="log-legend" aria-label="Legende">
              <span>
                <i className="log-chart__swatch" style={{ background: LOG_COLORS[0] }} /> {thisVersion ?? l.title}
              </span>
              <span>
                <i className="log-chart__swatch" style={{ background: LOG_COLORS[1] }} /> {seriesLabel(other)}
              </span>
            </div>
          )}
        </div>
        <div className="chip-row" role="group" aria-label="Messwerte">
          {l.channels.map((c) => (
            <button
              key={c.id}
              type="button"
              className="chip"
              aria-pressed={selected.includes(c.id)}
              disabled={!selected.includes(c.id) && selected.length >= MAX_CHANNELS}
              onClick={() => toggle(c.id)}
            >
              {channelLabel(c)}
            </button>
          ))}
        </div>
      </section>

      {compare.error && <ErrorNotice error={compare.error} onRetry={compare.reload} />}

      <section className="card section log-charts" aria-label="Diagramme" onPointerLeave={() => setHoverT(null)}>
        {selected.length === 0 && <p className="muted">Wähle oben mindestens einen Messwert.</p>}
        {l.channels
          .filter((c) => selected.includes(c.id))
          .map((c) => {
            const [times = [], values = []] = l.series[c.id] ?? [];
            const series: ChartSeries[] = [{ key: 'this', label: thisVersion ?? l.title, color: LOG_COLORS[0], times, values }];
            const match = other ? matchChannel(c, other.channels) : undefined;
            if (other && match) {
              const [t2 = [], v2 = []] = other.series[match.id] ?? [];
              series.push({ key: 'other', label: seriesLabel(other), color: LOG_COLORS[1], times: t2, values: v2 });
            }
            return (
              <div key={c.id}>
                <LogChart
                  title={channelLabel(c)}
                  unit={c.unit}
                  series={series}
                  xMax={xMax}
                  markers={l.markers}
                  hoverT={hoverT}
                  onHover={setHoverT}
                />
                {other && !match && <p className="muted log-charts__note">Nicht in „{other.title}“ enthalten.</p>}
              </div>
            );
          })}
      </section>

      <PerformancePanel runs={l.performance} />

      <section className="card section" aria-labelledby="stats-heading">
        <h2 id="stats-heading">Werte</h2>
        <TableWrap label="Werte je Messkanal">
          <table className="parts-table">
            <thead>
              <tr>
                <th scope="col">Messwert</th>
                <th scope="col">Einheit</th>
                <th scope="col" className="num">
                  Min
                </th>
                <th scope="col" className="num">
                  Ø
                </th>
                <th scope="col" className="num">
                  Max
                </th>
                {other && (
                  <th scope="col" className="num">
                    Max Vergleich
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {l.channels.map((c) => {
                const match = other ? matchChannel(c, other.channels) : undefined;
                return (
                  <tr key={c.id}>
                    <th scope="row">
                      {channelLabel(c)}
                    </th>
                    <td>{c.unit ?? '–'}</td>
                    <td className="num">{formatValue(c.min)}</td>
                    <td className="num">{formatValue(c.avg)}</td>
                    <td className="num">{formatValue(c.max)}</td>
                    {other && <td className="num">{match ? formatValue(match.max) : '–'}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </section>
    </div>
  );
}
