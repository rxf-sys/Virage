/** Pixels per millimetre where there is enough room: a Golf is 500 px long. */
export const FULL_SCALE = 0.118;
/** Below that, a further row is better than even smaller cars. */
const SMALLEST_SCALE = 0.054;
/** In a row that scrolls, one car is in view, and the beginning of the next one shows that there is more. */
const SCROLLING_SCALE = 0.0705;
/** At least that much is between two cars, as in the styles. */
const GAP = 32;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Puts cars side by side, all to one scale: how many are in a row, and how many pixels a millimetre has. */
export function arrange(lengths: number[], width: number, scrolls = false): { perRow: number; scale: number } {
  for (let rows = 1; ; rows++) {
    const perRow = Math.ceil(lengths.length / rows);
    const widest = Math.max(...Array.from({ length: rows }, (_, row) => sum(lengths.slice(row * perRow, (row + 1) * perRow))));
    const fitting = Math.min(FULL_SCALE, (width - GAP * (perRow - 1)) / widest);
    if (scrolls) return { perRow, scale: Math.max(fitting, Math.min(SCROLLING_SCALE, (width - GAP) / Math.max(...lengths))) };
    if (fitting >= SMALLEST_SCALE || perRow === 1) return { perRow, scale: fitting };
  }
}
