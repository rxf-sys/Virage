import { motion, useReducedMotion } from 'motion/react';
import type { ChartColor } from '../../lib/channelColors';
import { formatValue } from '../../lib/chart';
import type { GaugeStyle } from '../../lib/types';

interface GaugeProps {
  label: string;
  unit: string;
  value: number | undefined;
  min: number;
  max: number;
  color: ChartColor;
  style?: GaugeStyle;
  /** Marked as a warning from this value on. */
  warnFrom?: number | null;
}

/** Three quarters of a circle around (50, 50), open at the bottom. */
const DIAL = 'M 20.3 79.7 A 42 42 0 1 1 79.7 79.7';

/** Large live value; a dial or a bar shows where it sits in its range. */
export function Gauge({ label, unit, value, min, max, color, style = 'bar', warnFrom = null }: GaugeProps) {
  const reduceMotion = useReducedMotion();
  const share = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  const ratio = value === undefined ? 0 : share(value);
  const warning = warnFrom !== null && value !== undefined && value >= warnFrom;
  const stroke = `var(${warning ? '--red' : color})`;
  const transition = reduceMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 180, damping: 26 };

  const number = (
    <span className="gauge__value" aria-live="off">
      {value === undefined ? '–' : formatValue(Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10)}
      <span className="gauge__unit"> {unit}</span>
    </span>
  );

  return (
    <div className={`card gauge gauge--${style}`} role="group" aria-label={label} data-warning={warning || undefined}>
      <span className="label">{label}</span>
      {style === 'dial' ? (
        <div className="gauge__dial">
          <svg viewBox="0 0 100 86" aria-hidden="true">
            <path className="gauge__arc" d={DIAL} />
            {warnFrom !== null && share(warnFrom) < 1 && (
              <path className="gauge__arc gauge__arc--limit" d={DIAL} pathLength={1} strokeDasharray={`0 ${share(warnFrom)} 1`} />
            )}
            <motion.path className="gauge__arc" d={DIAL} pathLength={1} strokeDasharray="1 1" style={{ stroke }} initial={false} animate={{ strokeDashoffset: 1 - ratio }} transition={transition} />
          </svg>
          {number}
        </div>
      ) : (
        number
      )}
      {style === 'bar' && (
        <div className="gauge__track" aria-hidden="true">
          <motion.span className="gauge__fill" style={{ background: stroke }} animate={{ width: `${ratio * 100}%` }} transition={transition} />
        </div>
      )}
      {warnFrom !== null && (
        <span className="gauge__limit">
          {warning ? 'Warnung: ' : 'Warnung '}ab {formatValue(warnFrom)} {unit}
        </span>
      )}
    </div>
  );
}
