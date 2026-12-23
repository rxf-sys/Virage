import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { EmptyNote } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { ChartGroup } from '../components/logs/ChartGroup';
import { type ChartSeries, LogChart } from '../components/logs/LogChart';
import { LogStats } from '../components/logs/LogStats';
import { PerformancePanel } from '../components/logs/PerformancePanel';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { type ChartColor, COMPARE_COLOR, MAX_CHANNELS, useChannelColors } from '../lib/channelColors';
import { formatSeconds } from '../lib/chart';
import { formatDate, formatNumber } from '../lib/format';
import { channelLabel, matchChannel, versionLabel } from '../lib/logs';
import { queries } from '../lib/queries';
import type { LogChannel, LogDetail } from '../lib/types';
import { useAction } from '../lib/useAction';
import type { ChartView } from '../lib/useChartView';

const DEFAULT_CHANNELS = 3;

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
  const { busy, error, run } = useAction();
  const selected = picked ?? log.data?.channels.slice(0, DEFAULT_CHANNELS).map((c) => c.id) ?? [];
  const colorOf = useChannelColors(selected);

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
                <i className="log-chart__swatch log-chart__swatch--own" /> {thisVersion ?? l.title}
              </span>
              <span>
                <i className="log-chart__swatch" style={{ background: `var(${COMPARE_COLOR})` }} /> {seriesLabel(other)}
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
              {selected.includes(c.id) && <i className="chip__dot" style={{ background: `var(${colorOf(c.id)})` }} />}
              {channelLabel(c)}
            </button>
          ))}
        </div>
      </section>

      {compare.error && <ErrorNotice error={compare.error} onRetry={compare.refetch} />}

      <ChartGroup label="Diagramme" xMax={xMax}>
        {(view) => (
          <>
            {selected.length === 0 && <EmptyNote icon="live">Wähle oben mindestens einen Messwert.</EmptyNote>}
            {l.channels
              .filter((c) => selected.includes(c.id))
              .map((c) => (
                <ChannelChart key={c.id} channel={c} log={l} other={other} color={colorOf(c.id)} view={view} />
              ))}
          </>
        )}
      </ChartGroup>

      <PerformancePanel runs={l.performance} />

      <LogStats log={l} other={other} />
    </div>
  );
}

interface ChannelChartProps {
  channel: LogChannel;
  log: LogDetail;
  other: LogDetail | null;
  color: ChartColor;
  view: ChartView;
}

function ChannelChart({ channel, log, other, color, view }: ChannelChartProps) {
  const match = other ? matchChannel(channel, other.channels) : undefined;
  const series = useMemo(() => {
    const [times = [], values = []] = log.series[channel.id] ?? [];
    const list: ChartSeries[] = [{ key: 'own', color, times, values }];
    if (other && match) {
      const [otherTimes = [], otherValues = []] = other.series[match.id] ?? [];
      list.push({ key: 'compared', color: COMPARE_COLOR, times: otherTimes, values: otherValues });
    }
    return list;
  }, [log, channel.id, other, match, color]);

  return (
    <div>
      <LogChart title={channelLabel(channel)} unit={channel.unit} series={series} view={view} markers={log.markers} />
      {other && !match && <p className="muted log-charts__note">Nicht in „{other.title}“ enthalten.</p>}
    </div>
  );
}
