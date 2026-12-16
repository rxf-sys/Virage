interface VehicleSilhouetteProps {
  color?: string;
  /** Drives the car in from the left on mount. */
  animate?: boolean;
}

/** Neutral side view used when a vehicle has no cover photo. */
export function VehicleSilhouette({ color = 'var(--c-steel)', animate = true }: VehicleSilhouetteProps) {
  return (
    <svg viewBox="0 0 400 140" className="silhouette" aria-hidden="true">
      <ellipse cx="200" cy="126" rx="170" ry="7" fill="#08121d" />
      <g className={animate ? 'silhouette__car silhouette__car--drive' : 'silhouette__car'}>
        <path
          d="M20 104 L22 82 Q24 72 36 70 L118 62 Q146 38 180 30 L268 28 Q292 29 312 46 L340 68 Q372 72 380 84 L382 104 Z"
          style={{ fill: color }}
        />
        <path d="M152 62 L184 38 L262 36 L264 62 Z M272 62 L270 36 Q292 38 306 54 L310 62 Z" fill="#14202f" />
        {[92, 310].map((cx) => (
          <g key={cx} className={animate ? 'silhouette__wheel' : undefined}>
            <circle cx={cx} cy={104} r={25} fill="#08121d" />
            <circle cx={cx} cy={104} r={15} fill="#4a5a70" />
            <path d={`M${cx} 89v30M${cx - 15} 104h30`} stroke="#08121d" strokeWidth={2.5} />
          </g>
        ))}
      </g>
    </svg>
  );
}
