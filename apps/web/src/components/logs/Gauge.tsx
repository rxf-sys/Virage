import { motion, useReducedMotion } from 'motion/react';
import { formatValue } from '../../lib/chart';

interface GaugeProps {
  label: string;
  unit: string;
  value: number | undefined;
  min: number;
  max: number;
}

/** Large live value with a bar showing where it sits in the PID's range. */
export function Gauge({ label, unit, value, min, max }: GaugeProps) {
  const reduceMotion = useReducedMotion();
  const ratio = value === undefined ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)));
  return (
    <div className="card gauge" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <span className="gauge__value" aria-live="off">
        {value === undefined ? '–' : formatValue(Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10)}
        <span className="gauge__unit"> {unit}</span>
      </span>
      <div className="gauge__track" aria-hidden="true">
        <motion.span
          className="gauge__fill"
          animate={{ width: `${ratio * 100}%` }}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 180, damping: 26 }}
        />
      </div>
    </div>
  );
}
