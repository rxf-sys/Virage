import type { CarShape } from './shape';

/** The underside of a body from the front to the rear, around both wheels. `rx` is half the width of an arch in the coordinates of the drawing. */
const underside = ({ axles, wheel, sill }: CarShape, rx: number) =>
  [axles[1], axles[0]].map((x) => `L${x + rx} ${sill}L${x + rx} ${wheel.radius}A${rx} ${wheel.arch} 0 0 1 ${x - rx} ${wheel.radius}L${x - rx} ${sill}`).join('');

export const outlineOf = (shape: CarShape, rx = shape.wheel.arch) =>
  `${shape.tail}${shape.roof.slice(shape.roof.indexOf('C'))}${shape.nose}${underside(shape, rx)}Z`;
