import uPlot from 'uplot';
import { formatSeconds, formatValue, paddedRange, sampleReach, scaleRange, type TimeRange } from '../../lib/chart';

export interface PlotSeries {
  /** Name of a colour token. */
  color: string;
  times: number[];
  values: number[];
}

/** What the plot asks for when it needs it, so that it does not have to be rebuilt for every change. */
export interface PlotSource {
  range: TimeRange;
  markers: number[];
  onHover: (t: number | null) => void;
  onZoom: (range: TimeRange | null) => void;
}

const Y_AXIS_WIDTH = 56;
const X_AXIS_HEIGHT = 26;
/** Steps of the time axis: seconds, then parts of minutes. */
const TIME_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3600];
/** A shorter drag is a click. */
const MIN_DRAG_PX = 8;

/** Browsers send mouse events after a tap, and then the mouse is gone again. */
const TAP_ECHO_MS = 600;

/** The series on one time axis, which is what uPlot needs; their moments may differ. */
export const plotData = (series: PlotSeries[]): uPlot.AlignedData =>
  series.length === 1 ? [series[0]!.times, series[0]!.values] : uPlot.join(series.map((s) => [s.times, s.values]));

export function createPlot(host: HTMLElement, width: number, height: number, series: PlotSeries[], source: () => PlotSource): uPlot {
  const styles = getComputedStyle(host);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  const font = `${token('--text-caption')} ${styles.fontFamily}`;
  const axis: uPlot.Axis = { stroke: token('--label-2'), font, ticks: { show: false } };

  let touchedAt = -Infinity;

  const plot = new uPlot(
    {
      width,
      height,
      // The last label of the time axis is centered on the end of the plot.
      padding: [8, 28, 0, 0],
      legend: { show: false },
      scales: {
        x: { time: false },
        y: { range: (_, min, max) => paddedRange(min, max) },
      },
      axes: [
        { ...axis, size: X_AXIS_HEIGHT, space: 70, incrs: TIME_STEPS, grid: { show: false }, values: (_, ticks) => ticks.map(formatSeconds) },
        {
          ...axis,
          size: Y_AXIS_WIDTH,
          space: 32,
          grid: { stroke: token('--hairline'), width: 1 },
          values: (_, ticks) => ticks.map(formatValue),
        },
      ],
      series: [{}, ...series.map(({ color }): uPlot.Series => ({ stroke: token(color), width: 2, points: { size: 5 } }))],
      cursor: {
        y: false,
        points: { size: 9, width: 2, stroke: token('--bg-content'), fill: (_, i) => token(series[i - 1]!.color) },
        // No point on a recording that has ended or has a gap here.
        hover: { prox: (u) => (sampleReach(source().range) / (source().range[1] - source().range[0])) * u.over.clientWidth },
        // The zoom belongs to all charts of the group, so it is not applied here.
        drag: { x: true, y: false, setScale: false, dist: MIN_DRAG_PX },
        bind: {
          mouseleave: (_, __, leave) => (event) => {
            if (event.timeStamp - touchedAt > TAP_ECHO_MS) leave(event);
            return null;
          },
          dblclick: () => () => {
            source().onZoom(null);
            return null;
          },
        },
      },
      hooks: {
        setCursor: [({ cursor, posToVal }) => source().onHover(cursor.left === undefined || cursor.left < 0 ? null : posToVal(cursor.left, 'x'))],
        setSelect: [
          (u) => {
            const { left, width: selected } = u.select;
            if (selected >= MIN_DRAG_PX) source().onZoom([u.posToVal(left, 'x'), u.posToVal(left + selected, 'x')]);
            u.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
          },
        ],
        drawAxes: [(u) => drawMarkers(u, source().markers, token('--label-3'))],
      },
    },
    plotData(series),
    host,
  );
  plot.over.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'mouse') touchedAt = event.timeStamp;
  });
  followFingers(plot, source);
  followWheel(plot, source);
  // Text on a canvas stays as it was drawn, also when its font arrives later.
  if (!document.fonts.check(font)) void document.fonts.ready.then(() => plot.redraw(false));
  return plot;
}

/** Marks set in VCDS while recording. */
function drawMarkers({ ctx, bbox, valToPos, scales }: uPlot, markers: number[], color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = uPlot.pxRatio;
  ctx.setLineDash([3 * uPlot.pxRatio, 4 * uPlot.pxRatio]);
  for (const t of markers) {
    if (t < scales.x!.min! || t > scales.x!.max!) continue;
    const x = Math.round(valToPos(t, 'x', true));
    ctx.beginPath();
    ctx.moveTo(x, bbox.top);
    ctx.lineTo(x, bbox.top + bbox.height);
    ctx.stroke();
  }
  ctx.restore();
}

/** uPlot only knows the mouse: one finger moves the crosshair, two zoom and move what is visible. */
function followFingers(u: uPlot, source: () => PlotSource) {
  const fingers = new Map<number, number>();
  /** The moments the two fingers were put on. */
  let held: [number, number] | null = null;
  const position = (event: PointerEvent) => event.clientX - u.over.getBoundingClientRect().left;

  const follow = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, position(event));
    const [a = 0, b] = [...fingers.values()];
    if (b === undefined) {
      u.setCursor({ left: Math.min(Math.max(0, a), u.over.clientWidth - 1), top: 1 });
    } else if (held && Math.abs(b - a) >= MIN_DRAG_PX) {
      const secondsPerPx = (held[1] - held[0]) / (b - a);
      if (secondsPerPx <= 0) return;
      const from = held[0] - a * secondsPerPx;
      source().onZoom([from, from + u.over.clientWidth * secondsPerPx]);
    }
  };
  const release = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    held = null;
  };

  u.over.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || fingers.size === 2) return;
    fingers.set(event.pointerId, position(event));
    const [a = 0, b] = [...fingers.values()];
    held = b === undefined ? null : [u.posToVal(a, 'x'), u.posToVal(b, 'x')];
    follow(event);
  });
  u.over.addEventListener('pointermove', follow);
  u.over.addEventListener('pointerup', release);
  u.over.addEventListener('pointercancel', release);
}

/** Pinching on a trackpad arrives as a wheel event with ctrl; sideways moves what is visible. */
function followWheel(u: uPlot, source: () => PlotSource) {
  u.over.addEventListener(
    'wheel',
    (event) => {
      const { range, onZoom } = source();
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const t = u.posToVal(event.clientX - u.over.getBoundingClientRect().left, 'x');
        onZoom(scaleRange(range, Math.exp(event.deltaY / 100), t));
      } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        event.preventDefault();
        const moved = (event.deltaX / u.over.clientWidth) * (range[1] - range[0]);
        onZoom([range[0] + moved, range[1] + moved]);
      }
    },
    { passive: false },
  );
}
