import { motion, useReducedMotion } from 'motion/react';

interface LogoMarkProps {
  size?: number;
  /** Draws the mark stroke by stroke on mount. */
  animate?: boolean;
  /** Stroke colour; the apex dot stays sage. */
  color?: string;
  title?: string;
}

const STRAIGHT = 'M26 28 L58 94';
const CURVE = 'M58 94 C66 66 78 40 100 24';
const EASE = [0.6, 0, 0.2, 1] as const;

/** Virage mark: a straight approach and a curved racing line meeting in a V, with the apex dot. */
export function LogoMark({ size = 32, animate = false, color = 'var(--c-sand)', title }: LogoMarkProps) {
  const reduceMotion = useReducedMotion();
  const draw = animate && !reduceMotion;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <motion.path
        d={STRAIGHT}
        fill="none"
        style={{ stroke: color }}
        strokeWidth={12}
        strokeLinecap="round"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}
      />
      <motion.path
        d={CURVE}
        fill="none"
        style={{ stroke: color }}
        strokeWidth={12}
        strokeLinecap="round"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.6 }}
      />
      <motion.circle
        cx={76}
        cy={80}
        r={7.5}
        fill="#778d7a"
        initial={draw ? { scale: 0 } : false}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 14, delay: 1.35 }}
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      />
    </svg>
  );
}
