import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { type ChartSeries, LogChart } from '../components/logs/LogChart';
import { LogStats } from '../components/logs/LogStats';
import { PerformancePanel } from '../components/logs/PerformancePanel';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { formatSeconds } from '../lib/chart';
import { formatDate, formatNumber } from '../lib/format';
import { channelLabel, LOG_COLORS, matchChannel, versionLabel } from '../lib/logs';
import { queries } from '../lib/queries';
import type { LogDetail } from '../lib/types';
import { useAction } from '../lib/useAction';

const DEFAULT_CHANNELS = 3;
const MAX_CHANNELS = 6;

export function LogPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const log = useQuery(queries.log(id));
  const vehicleId = log.data?.vehicleId ?? null;
  const siblings = useQuery({ ...queries.vehicleLogs(vehicleId ?? ''), enabled: Boolean(vehicleId) });
  const versions = useQuery({ ...queries.vehicleVersions(vehicleId ?? ''), enabled: Boolean(vehicleId) });
  const [params, setParams] = useSearchParams();
  const compareId = params.get('compare') ?? '';
  const setCompareId = (value: string) => setParams(value ? { compare: value } : {}, { replace: true });
  const compare = useQuery({ ...queries.log(compareId), enabled: compareId !== '' });
  const [picked, setPicked] = useState<string[] | null>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const { busy, error, run } = useAction();

  if (log.error && !log.data) {
    return (
      <div className="page">
        <ErrorNotice error={log.error} onRetry={log.refetch} />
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

  async function deleteLog() {
    if (await run(() => api.deleteLog(l.id))) navigate(`/vehicles/${l.vehicleId}?tab=data`);
  }

  const seriesLabel = (entry: LogDetail) => versionLabel(versions.data, entry.versionId) ?? entry.title;

  return (
    <div className="page">
      <PageHeader
        back={{ to: `/vehicles/${l.vehicleId}?tab=data`, label: 'Daten' }}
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
        menu={{
          label: 'Aktionen für die Messfahrt',
          disabled: busy,
          items: [
            { label: 'CSV herunterladen', href: l.fileUrl, download: true, prominent: true },
            {
              label: 'Messfahrt löschen',
              onAction: () => void deleteLog(),
              confirm: { title: 'Messfahrt löschen?', text: 'Die Messfahrt wird mit der Originaldatei endgültig gelöscht.', confirmLabel: 'Endgültig löschen' },
            },
          ],
        }}
      />

      {error && <ErrorNotice error={error} />}

      <section className="card log-controls" aria-label="Darstellung">
        <div className="log-controls__row">
          <label className="select">
            <span className="field__label">Version</span>
            <select
              value={l.versionId ?? ''}
              disabled={busy}
              onChange={(e) => void run(() => api.updateLog(l.id, { versionId: e.target.value || null }))}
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

      {compare.error && <ErrorNotice error={compare.error} onRetry={compare.refetch} />}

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

      <LogStats log={l} other={other} />
    </div>
  );
}
