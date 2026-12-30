interface LogoMarkProps {
  size?: number;
  /** Draws the mark stroke by stroke on mount. */
  animate?: boolean;
  title?: string;
}

/** Virage mark: a straight approach and a curved racing line meeting in a V, with the apex dot. */
export function LogoMark({ size = 32, animate = false, title }: LogoMarkProps) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 12, strokeLinecap: 'round', pathLength: 1 } as const;
  return (
    <svg
      className={animate ? 'logo logo--draw' : 'logo'}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path {...stroke} d="M26 28 L58 94" />
      <path {...stroke} d="M58 94 C66 66 78 40 100 24" />
      <circle cx={76} cy={80} r={7.5} fill="#778d7a" />
    </svg>
  );
}
