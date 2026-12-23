import type { ReactNode } from 'react';
import { formatSeconds } from '../../lib/chart';
import { type ChartView, useChartView } from '../../lib/useChartView';
import { useMediaQuery } from '../../lib/useMediaQuery';

interface ChartGroupProps {
  label: string;
  /** Length of the longest recording in seconds. */
  xMax: number;
  children: (view: ChartView) => ReactNode;
}

/** Charts below each other that share their time axis, their crosshair and their zoom. */
export function ChartGroup({ label, xMax, children }: ChartGroupProps) {
  const view = useChartView(xMax);
  const touch = useMediaQuery('(pointer: coarse)');
  return (
    <section className="card section log-charts" aria-label={label}>
      <div className="log-charts__zoom">
        {view.zoomed ? (
          <>
            <span role="status">
              {formatSeconds(view.range[0])} bis {formatSeconds(view.range[1])}
            </span>
            <button type="button" className="btn btn--small" onClick={() => view.zoomTo(null)}>
              Alles zeigen
            </button>
          </>
        ) : (
          <span className="muted">{touch ? 'Mit zwei Fingern vergrößerst du einen Abschnitt.' : 'Ziehe über ein Diagramm, um einen Abschnitt zu vergrößern.'}</span>
        )}
      </div>
      {children(view)}
    </section>
  );
}
