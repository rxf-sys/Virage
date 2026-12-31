import { useQuery } from '@tanstack/react-query';
import { loadChunk } from '../../lib/chunks';
import type { BodyType } from '../../lib/types';
import type { CarShape } from './shapes/shape';

/** Files of their own, so that a page only loads the bodies it shows. */
export const SHAPES: Record<BodyType, () => Promise<{ default: CarShape }>> = {
  hatchback: () => import('./shapes/hatchback'),
  saloon: () => import('./shapes/saloon'),
  estate: () => import('./shapes/estate'),
  coupe: () => import('./shapes/coupe'),
  convertible: () => import('./shapes/convertible'),
  suv: () => import('./shapes/suv'),
  mpv: () => import('./shapes/mpv'),
  van: () => import('./shapes/van'),
  pickup: () => import('./shapes/pickup'),
};

/**
 * The drawing of a body as soon as it is loaded. If that fails, its place stays empty until the next try, which is
 * when the page comes back into view: the name of the car is next to it, so an error message would say more than is missing.
 */
export const useCarShape = (body: BodyType): CarShape | undefined =>
  useQuery({ queryKey: ['car-shape', body], queryFn: async () => (await loadChunk(SHAPES[body])).default, staleTime: Infinity }).data;
