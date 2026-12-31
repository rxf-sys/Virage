import type { BodyType, Vehicle } from './types';

/** Millimetres of a typical car with that body: what its drawing measures. */
export const BODY_SIZES: Record<BodyType, { length: number; height: number }> = {
  hatchback: { length: 4268, height: 1442 },
  saloon: { length: 4725, height: 1427 },
  estate: { length: 4690, height: 1466 },
  coupe: { length: 4500, height: 1362 },
  convertible: { length: 4400, height: 1336 },
  suv: { length: 4500, height: 1668 },
  mpv: { length: 4540, height: 1652 },
  van: { length: 4408, height: 1822 },
  pickup: { length: 5280, height: 1816 },
};

/** Names that tell the body; the first one that matches decides, so the more specific ones come first. */
const NAMES: [RegExp, BodyType][] = [
  [/cabrio|roadster|sp[iy]der|\bmx-?5\b|boxster/i, 'convertible'],
  [/(active|gran) tourer|touran|sharan|zafira|s-max|galaxy|multivan|espace/i, 'mpv'],
  [/\bvariant\b|avant\b|touring|tourer|kombi|turnier|t-modell|caravan|allroad|alltrack|shooting brake/i, 'estate'],
  [/coup[eé]|scirocco|cayman/i, 'coupe'],
  [/limousine|sedan|jetta|passat/i, 'saloon'],
  [/\bsuv\b|tiguan|touareg|t-roc|kodiaq|karoq|ateca|macan|cayenne|\b[qx][1-8]\b|\bgl[abceks]\b/i, 'suv'],
  [/kasten|caddy|transporter|vito|sprinter|crafter|transit/i, 'van'],
  [/pick-?up|amarok|hilux|ranger/i, 'pickup'],
];

type Named = Pick<Vehicle, 'model' | 'variant' | 'bodyType'>;

/** The body the owner chose, else the one its name tells, else the most common one. */
export function bodyOf({ model, variant, bodyType }: Named): BodyType {
  const name = `${model} ${variant ?? ''}`;
  return bodyType ?? NAMES.find(([pattern]) => pattern.test(name))?.[1] ?? 'hatchback';
}

/** The size a car is drawn in. Short cars are about as high as long ones, so only the length is the owner's. */
export function carSize(vehicle: Named & Pick<Vehicle, 'lengthMm'>) {
  const body = bodyOf(vehicle);
  return { body, length: vehicle.lengthMm ?? BODY_SIZES[body].length, height: BODY_SIZES[body].height };
}
