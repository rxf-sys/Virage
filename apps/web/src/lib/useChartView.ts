import { useState } from 'react';
import { clampRange, type TimeRange } from './chart';

export interface ChartView {
  /** What is visible of the time axis. */
  range: TimeRange;
  zoomed: boolean;
  /** The moment under the pointer. */
  hoverT: number | null;
  setHoverT: (t: number | null) => void;
  /** Shows only this part, or everything again with null. */
  zoomTo: (range: TimeRange | null) => void;
}

/** One time axis for all charts of a group: the same moment and the same part of it are visible in each. */
export function useChartView(xMax: number): ChartView {
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [zoom, setZoom] = useState<TimeRange | null>(null);
  // The recordings on the page may have changed since the user zoomed in.
  const visible = zoom && clampRange(zoom, xMax);
  return {
    range: visible ?? [0, xMax],
    zoomed: visible !== null,
    hoverT,
    setHoverT,
    zoomTo: (range) => setZoom(range && clampRange(range, xMax)),
  };
}
