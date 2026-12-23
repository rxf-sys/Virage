import { describe, expect, it } from 'vitest';
import { assignSlots } from './channelColors';

describe('assignSlots', () => {
  it('hands out the colours in order', () => {
    expect(assignSlots({}, ['a', 'b'])).toEqual({ a: 0, b: 1 });
  });

  it('does not repaint what stays and reuses what is free', () => {
    const slots = assignSlots({}, ['a', 'b', 'c']);
    const without = assignSlots(slots, ['b', 'c']);
    expect(without).toEqual({ b: 1, c: 2 });
    expect(assignSlots(without, ['b', 'c', 'd'])).toEqual({ b: 1, c: 2, d: 0 });
  });

  it('returns the same object when nothing changed', () => {
    const slots = assignSlots({}, ['a', 'b']);
    expect(assignSlots(slots, ['b', 'a'])).toBe(slots);
  });
});
