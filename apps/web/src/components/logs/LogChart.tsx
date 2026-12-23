import 'uplot/dist/uPlot.min.css';
import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef } from 'react';
import type uPlot from 'uplot';
import type { ChartColor } from '../../lib/channelColors';
import { formatDelta, formatSeconds, formatValue, maxWithin, scaleRange, valueAt } from '../../lib/chart';
import { useAppearance } from '../../lib/useAppearance';
import type { ChartView } from '../../lib/useChartView';
import { useElementWidth } from '../../lib/useElementWidth';
import { createPlot, plotData, type PlotSource } from './plot';

export interface ChartSeries {
  key: string;
  color: ChartColor;
  times: number[];
  values: number[];
}

interface LogChartProps {
  title: string;
  unit: string | null;
  /** The channel, and the same one of a second recording to compare it with. */
  series: ChartSeries[];
  /** Shared by the charts of a group, so that they show the same moment and part. */
  view: ChartView;
  markers?: number[];
  height?: number;
}

const NO_MARKERS: number[] = [];
const KEY_STEPS = 50;
const KEY_ZOOM = 0.5;

/** One measuring channel over time, with the values at the crosshair (or the maximum) next to its name. */
export function LogChart({ title, unit, series, view, markers = NO_MARKERS, height = 190 }: LogChartProps) {
  const [host, width] = useElementWidth<HTMLDivElement>();
  const plot = useRef<uPlot>(null);
  const titleId = useId();
  const appearance = useAppearance();
  const { range, hoverT, setHoverT, zoomTo } = view;
  const [from, to] = range;
  const colors = series.map((s) => s.color).join();

  const source = useRef<PlotSource>(null);
  const latest = useRef({ width, height, series });
  useLayoutEffect(() => {
    source.current = { range, markers, onHover: setHoverT, onZoom: zoomTo };
    latest.current = { width, height, series };
  });

  // Colours are fixed when the plot is built; everything else is handed over below.
  useEffect(() => {
    const { width: w, height: h, series: s } = latest.current;
    const created = createPlot(host.current!, w, h, s, () => source.current!);
    plot.current = created;
    return () => created.destroy();
  }, [host, colors, appearance]);

  useEffect(() => plot.current!.setSize({ width, height }), [width, height]);

  useEffect(() => {
    plot.current!.setData(plotData(series), false);
    plot.current!.setScale('x', { min: from, max: to });
  }, [series, markers, from, to, colors, appearance]);

  // The pointer is over one chart, the crosshair is in all of them.
  useEffect(() => {
    const u = plot.current!;
    const left = hoverT === null || hoverT < from || hoverT > to ? -10 : u.valToPos(hoverT, 'x');
    if (Math.abs((u.cursor.left ?? -10) - left) > 0.5) u.setCursor({ left, top: left < 0 ? -10 : 1 }, false);
  }, [hoverT, series, from, to, width, colors, appearance]);

  const shown = hoverT !== null && hoverT >= from && hoverT <= to ? hoverT : null;
  const values = series.map((s) => (shown === null ? maxWithin(s.times, s.values, range) : valueAt(s.times, s.values, shown, range)));
  const [own, compared] = values;
  const moment = shown === null ? 'Max' : formatSeconds(shown);
  const withUnit = (v: number | undefined) => (v === undefined ? 'kein Wert' : `${formatValue(v)}${unit ? ` ${unit}` : ''}`);

  function handleKey(event: KeyboardEvent) {
    const step = (to - from) / KEY_STEPS;
    const moves: Record<string, number> = {
      ArrowLeft: (shown ?? from + step) - step,
      ArrowRight: (shown ?? from - step) + step,
      Home: from,
      End: to,
    };
    const move = moves[event.key];
    if (move !== undefined) setHoverT(Math.min(to, Math.max(from, move)));
    else if (event.key === '+') zoomTo(scaleRange(range, KEY_ZOOM, shown ?? undefined));
    else if (event.key === '-') zoomTo(scaleRange(range, 1 / KEY_ZOOM, shown ?? undefined));
    else if (event.key === 'Escape' && view.zoomed) zoomTo(null);
    else return;
    event.preventDefault();
  }

  return (
    <figure className="log-chart">
      <figcaption className="log-chart__caption">
        <span id={titleId} className="log-chart__title">
          {title}
          {unit && <span className="log-chart__unit"> {unit}</span>}
        </span>
        <span className="log-chart__readout" aria-hidden="true">
          <span className="log-chart__moment">{moment}</span>
          {series.map((s, i) => (
            <span key={s.key} className="log-chart__value">
              <i className="log-chart__swatch" style={{ background: `var(${s.color})` }} />
              {values[i] === undefined ? '–' : formatValue(values[i])}
            </span>
          ))}
          {own !== undefined && compared !== undefined && <span className="badge log-chart__delta">{formatDelta(own - compared)}</span>}
        </span>
      </figcaption>
      <div
        ref={host}
        className="log-chart__plot"
        role="slider"
        tabIndex={0}
        aria-labelledby={titleId}
        aria-orientation="horizontal"
        aria-valuemin={from}
        aria-valuemax={to}
        aria-valuenow={shown ?? from}
        aria-valuetext={`${moment}: ${values.map(withUnit).join(', Vergleich ')}`}
        onKeyDown={handleKey}
      />
    </figure>
  );
}
