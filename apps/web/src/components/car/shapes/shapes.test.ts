import { describe, expect, it } from 'vitest';
import { BODY_SIZES } from '../../../lib/bodies';
import { BODY_TYPES } from '../../../lib/types';
import { SHAPES } from '../useCarShape';
import type { CarShape } from './shape';

const NUMBERS_OF: Record<string, number> = { M: 2, L: 2, C: 6, Z: 0 };

/** All points of a path; fails for commands without the numbers they need. */
function points(path: string): [x: number, y: number][] {
  const commands = [...path.matchAll(/([A-Za-z])([^A-Za-z]*)/g)];
  expect(commands.map(([text]) => text).join('')).toBe(path);
  return commands.flatMap(([text, command = '', rest = '']) => {
    const numbers = rest.trim() === '' ? [] : rest.trim().split(/\s+/).map(Number);
    expect(numbers.every(Number.isFinite) && numbers.length === NUMBERS_OF[command], text).toBe(true);
    return Array.from({ length: numbers.length / 2 }, (_, i): [number, number] => [numbers[2 * i]!, numbers[2 * i + 1]!]);
  });
}

const texts = ({ wheel: _wheel, lines = [], ...shape }: CarShape) => [
  ...Object.values(shape).filter((value) => typeof value === 'string'),
  ...lines.map(({ path }) => path),
];

describe.each(BODY_TYPES)('the drawing of a %s', (body) => {
  const { length, height } = BODY_SIZES[body];

  it('consists of valid paths that stay within its size', async () => {
    const { default: shape } = await SHAPES[body]();
    for (const path of texts(shape)) {
      for (const [x, y] of points(path)) {
        expect(x >= -5 && x <= length + 5 && y >= 0 && y <= height + 50, `${x} ${y} in ${path}`).toBe(true);
      }
    }
  });

  it('has an outline that is closed, stands on the ground and fills its size', async () => {
    const { default: shape } = await SHAPES[body]();
    const [tail, roof, nose] = [points(shape.tail), points(shape.roof), points(`M0 0${shape.nose}`).slice(1)];
    expect(roof[0]).toEqual(tail.at(-1));
    const outline = [...tail, ...roof, ...nose];
    const xs = outline.map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.99 * length);
    // An open car is as high as its windscreen. Points beside a curve can lie a little above it.
    if (!shape.behind) expect(Math.abs(Math.max(...outline.map(([, y]) => y)) - height)).toBeLessThan(0.01 * height);

    const { axles, wheel } = shape;
    expect(axles[0] - wheel.arch).toBeGreaterThan(0);
    expect(axles[1] + wheel.arch).toBeLessThan(length);
    expect(shape.sill).toBeLessThan(wheel.radius);
    expect(wheel.rim < wheel.radius && wheel.radius < wheel.arch).toBe(true);
  });
});
