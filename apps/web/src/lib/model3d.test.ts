import { describe, expect, it } from 'vitest';
import { fitToGround, MODEL_LENGTH_M, roundPosition, supportsWebGl } from './model3d';

describe('roundPosition', () => {
  it('rounds to millimetres and normalises negative zero', () => {
    expect(roundPosition([1.23456, -0.0001, 2])).toEqual([1.235, 0, 2]);
    expect(Object.is(roundPosition([-0.0001, 0, 0])[0], -0)).toBe(false);
  });
});

describe('fitToGround', () => {
  it('scales the longest horizontal side to the default length and puts the model on the ground', () => {
    // A model in centimetres, offset from the origin.
    const fit = fitToGround([100, 50, -90], [530, 190, 90]);
    expect(fit.scale).toBeCloseTo(MODEL_LENGTH_M / 430);
    expect(fit.offset[0]).toBeCloseTo(-315 * fit.scale, 3);
    expect(fit.offset[1]).toBeCloseTo(-50 * fit.scale, 3);
    expect(fit.offset[2]).toBe(0);
  });

  it('uses the depth when the model is oriented along z', () => {
    expect(fitToGround([-1, 0, -2], [1, 1.4, 2]).scale).toBeCloseTo(MODEL_LENGTH_M / 4);
  });

  it('keeps the scale for empty or degenerate boxes', () => {
    expect(fitToGround([0, 0, 0], [0, 0, 0]).scale).toBe(1);
    expect(fitToGround([Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity])).toEqual({ scale: 1, offset: [0, 0, 0] });
  });
});

describe('supportsWebGl', () => {
  it('is false without a WebGL implementation', () => {
    expect(supportsWebGl()).toBe(false);
  });
});
