import { paintColor } from '../lib/paint';

/** The colour of the car next to its name; decoration, the name of the paint is in the master data. */
export function PaintDot({ colorName }: { colorName: string | null }) {
  const color = paintColor(colorName);
  return color ? <i className="paint-dot" style={{ background: color }} aria-hidden="true" /> : null;
}
