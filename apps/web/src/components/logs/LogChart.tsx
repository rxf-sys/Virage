import { type PointerEvent, useId } from 'react';
import { domain, downsample, formatSeconds, formatValue, nearestIndex, niceTicks } from '../../lib/chart';
import { useElementWidth } from '../../lib/useElementWidth';

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  times: number[];
  values: number[];
}

interface LogChartProps {
  title: string;
  unit: string | null;
  series: ChartSeries[];
  /** Shared x range in seconds, so stacked charts line up. */
  xMax: number;
  markers?: number[];
  hoverT: number | null;
  onHover: (t: number | null) => void;
  height?: number;
}

const M = { top: 12, right: 14, bottom: 26, left: 56 };

/** One measuring channel over time; several series (e.g. a comparison log) share its single y axis. */
export function LogChart({ title, unit, series, xMax, markers = [], hoverT, onHover, height = 190 }: LogChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const titleId = useId();
  const plotW = Math.max(1, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const [yMin, yMax] = domain(series.map((s) => s.values));
  const x = (t: number) => M.left + (xMax > 0 ? (t / xMax) * plotW : 0);
  const y = (v: number) => M.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const yTicks = niceTicks(yMin, yMax, 4).filter((v) => v >= yMin && v <= yMax);
  const xTicks = niceTicks(0, xMax, Math.max(2, Math.floor(plotW / 110))).filter((t) => t <= xMax);

  const paths = series.map((s) => {
    const points = downsample(s.times, s.values, Math.ceil(plotW));
    const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    return { ...s, d };
  });

  const hovered =
    hoverT === null
      ? []
      : series.flatMap((s) => {
          const i = nearestIndex(s.times, hoverT);
          if (i < 0 || Math.abs(s.times[i]! - hoverT) > Math.max(0.5, xMax / 100)) return [];
          return [{ key: s.key, label: s.label, color: s.color, t: s.times[i]!, v: s.values[i]! }];
        });

  function handleMove(event: PointerEvent<SVGRectElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    onHover(Math.min(xMax, Math.max(0, ratio * xMax)));
  }

  const tooltipLeft = hoverT !== null ? x(hoverT) : 0;
  const flip = tooltipLeft > width - 180;

  return (
    <figure className="log-chart" aria-labelledby={titleId}>
      <figcaption id={titleId} className="log-chart__title">
        {title}
        {unit && <span className="log-chart__unit"> {unit}</span>}
      </figcaption>
      <div ref={ref} className="log-chart__plot">
        <svg width={width} height={height} role="img" aria-label={`Verlauf ${title}`}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={M.left} x2={M.left + plotW} y1={y(v)} y2={y(v)} className="log-chart__grid" />
              <text x={M.left - 8} y={y(v)} className="log-chart__tick" textAnchor="end" dominantBaseline="middle">
                {formatValue(v)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={height - 6} className="log-chart__tick" textAnchor="middle">
              {formatSeconds(t)}
            </text>
          ))}
          {markers.map((t, i) => (
            <line key={`m${i}`} x1={x(t)} x2={x(t)} y1={M.top} y2={M.top + plotH} className="log-chart__marker" />
          ))}
          {paths.map((p) => (
            <path key={p.key} d={p.d} fill="none" style={{ stroke: p.color }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {hoverT !== null && (
            <line x1={x(hoverT)} x2={x(hoverT)} y1={M.top} y2={M.top + plotH} className="log-chart__crosshair" />
          )}
          {hovered.map((h) => (
            <circle key={h.key} cx={x(h.t)} cy={y(h.v)} r={4} style={{ fill: h.color }} className="log-chart__dot" />
          ))}
          <rect
            x={M.left}
            y={M.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={handleMove}
            onPointerDown={handleMove}
            onPointerLeave={() => onHover(null)}
          />
        </svg>
        {hovered.length > 0 && (
          <div
            className="log-chart__tooltip"
            style={flip ? { right: width - tooltipLeft + 12 } : { left: tooltipLeft + 12 }}
            role="status"
          >
            <span className="log-chart__tooltip-time">{formatSeconds(hovered[0]!.t)}</span>
            {hovered.map((h) => (
              <span key={h.key} className="log-chart__tooltip-row">
                <i className="log-chart__swatch" style={{ background: h.color }} />
                {series.length > 1 && <span className="log-chart__tooltip-label">{h.label}</span>}
                <strong>
                  {formatValue(h.v)}
                  {unit ? ` ${unit}` : ''}
                </strong>
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
