import { type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { textWidth } from '../../lib/axis';

/** What is told about one value of a chart. */
export interface Readout {
  title: string;
  notes?: string[];
  /** `mark` is the class that gives a kind its colour. */
  rows?: { label: string; value: string; mark?: string }[];
}

interface ChartProps {
  /** The element whose `width` was measured with `useElementWidth`. */
  host: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  /** What the chart shows; its values are told one at a time. */
  label: string;
  /** Where the values stand, from left to right. */
  positions: number[];
  readout: (index: number) => Readout;
  /** The drawing, with the value that is being told. */
  children: (active: number | null) => ReactNode;
}

const inWords = ({ title, notes = [], rows = [] }: Readout) => `${title}: ${[...notes, ...rows.map(({ label, value }) => `${label} ${value}`)].join(', ')}`;

/** The frame of all charts made of SVG. Pointer, finger and arrow keys move one marker from value to value. */
export function Chart({ host, width, height, label, positions, readout, children }: ChartProps) {
  const [marker, setMarker] = useState<number | null>(null);
  const last = positions.length - 1;
  // Fewer values than before, such as years instead of months.
  const active = marker !== null && marker <= last ? marker : null;
  const open = active !== null;

  // A finger leaves the chart when it is lifted, but then the values are still to be read.
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!host.current?.contains(event.target as Node)) setMarker(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, host]);

  function follow(event: PointerEvent<HTMLDivElement>) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setMarker(positions.reduce((best, position, i) => (Math.abs(position - x) < Math.abs(positions[best]! - x) ? i : best), 0));
  }

  function handleKey(event: KeyboardEvent) {
    const moves: Record<string, number | null> = {
      ArrowRight: active === null ? 0 : Math.min(last, active + 1),
      ArrowLeft: active === null ? last : Math.max(0, active - 1),
      Home: 0,
      End: last,
      Escape: null,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setMarker(next);
  }

  return (
    <div
      ref={host}
      className="chart"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={1}
      aria-valuemax={positions.length}
      aria-valuenow={(active ?? last) + 1}
      aria-valuetext={inWords(readout(active ?? last))}
      onKeyDown={handleKey}
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerLeave={(event) => event.pointerType === 'mouse' && setMarker(null)}
      onBlur={() => setMarker(null)}
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {children(active)}
      </svg>
      {active !== null && <Tip x={positions[active]!} width={width} {...readout(active)} />}
    </div>
  );
}

/** Between the marker and what is told about it. */
const TIP_DISTANCE = 14;

function Tip({ x, width, title, notes = [], rows = [] }: Readout & { x: number; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // Next to the marker where there is room, otherwise as close as the edges allow.
  useLayoutEffect(() => {
    const tip = ref.current!;
    const room = width - tip.offsetWidth;
    const right = x + TIP_DISTANCE;
    tip.style.left = `${Math.max(0, Math.min(room, right > room ? x - TIP_DISTANCE - tip.offsetWidth : right))}px`;
  });
  return (
    <div ref={ref} className="tip chart__tip" aria-hidden="true">
      <strong>{title}</strong>
      {notes.map((note) => (
        <span key={note} className="tip__note">
          {note}
        </span>
      ))}
      {rows.map(({ label, value, mark }) => (
        <span key={label} className="chart__row">
          {mark && <i className={`legend__mark ${mark}`} />}
          <span>{label}</span>
          <strong>{value}</strong>
        </span>
      ))}
    </div>
  );
}

/** Between the numbers of the axis and the lines they belong to. */
const LABEL_DISTANCE = 9;

/** Where the drawing begins, right of the longest number. */
export const axisWidth = (labels: string[]) => Math.max(...labels.map(textWidth)) + LABEL_DISTANCE;

interface ValueAxisProps {
  ticks: number[];
  labels: string[];
  y: (value: number) => number;
  left: number;
  right: number;
}

/** Horizontal lines with their numbers. */
export function ValueAxis({ ticks, labels, y, left, right }: ValueAxisProps) {
  return ticks.map((tick, i) => (
    <g key={tick}>
      <path className={tick === 0 ? 'chart__base' : 'chart__line'} d={`M${left} ${y(tick)}H${right}`} />
      <text x={left - LABEL_DISTANCE} y={y(tick)} dy="0.32em" textAnchor="end">
        {labels[i]}
      </text>
    </g>
  ));
}

type Point = readonly [x: number, y: number];

export const linePath = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;

/** Stays at a value until the next one. */
export const stepPath = ([first, ...rest]: Point[]) => (first ? `M${first[0]} ${first[1]}${rest.map(([x, y]) => `H${x.toFixed(1)}V${y.toFixed(1)}`).join('')}` : '');
