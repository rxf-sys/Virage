import type { Vec3 } from './types';

/** Length the default car and uploaded models are scaled to, in metres (roughly a Golf). */
export const MODEL_LENGTH_M = 4.3;

/** Millimetre precision is plenty for markers and keeps stored values readable. */
export function roundPosition([x, y, z]: Vec3): Vec3 {
  const round = (n: number) => Math.round(n * 1000) / 1000 + 0;
  return [round(x), round(y), round(z)];
}

export interface FitTransform {
  scale: number;
  offset: Vec3;
}

/**
 * Scale and offset that put a model of arbitrary units on the ground (y = 0),
 * centred on x/z, with its longest horizontal side MODEL_LENGTH_M long.
 */
export function fitToGround(min: Vec3, max: Vec3): FitTransform {
  // An empty scene has an inverted infinite box.
  if (![...min, ...max].every(Number.isFinite)) return { scale: 1, offset: [0, 0, 0] };
  const longest = Math.max(max[0] - min[0], max[2] - min[2]);
  const scale = longest > 0 ? MODEL_LENGTH_M / longest : 1;
  const offset: Vec3 = [-((min[0] + max[0]) / 2) * scale, -min[1] * scale, -((min[2] + max[2]) / 2) * scale];
  return { scale, offset: roundPosition(offset) };
}

/** Whether the browser can create a WebGL context at all. */
export function supportsWebGl(): boolean {
  if (typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    // Phones allow only a few live contexts, so the probe must not keep one.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    // Some browsers throw instead of returning null when WebGL is blocked.
    return false;
  }
}
