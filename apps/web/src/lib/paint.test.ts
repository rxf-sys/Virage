import { describe, expect, it } from 'vitest';
import { paintColor } from './paint';

describe('paintColor', () => {
  it('reads the colour from the name of the paint', () => {
    expect(paintColor('Tornadorot')).toBe(paintColor('Misano Red Perleffekt'));
    expect(paintColor('Deep Black Perleffekt')).toBe(paintColor('schwarz'));
    expect(paintColor('Reinweiß')).toBeDefined();
  });

  it('does not guess', () => {
    expect(paintColor('Nardo')).toBeUndefined();
    expect(paintColor('')).toBeUndefined();
    expect(paintColor(null)).toBeUndefined();
  });
});
