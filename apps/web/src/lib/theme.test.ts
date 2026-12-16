import { describe, expect, it } from 'vitest';
import { readThemeChoice, resolveTheme } from './theme';

describe('theme', () => {
  it('reads a stored choice and falls back to auto', () => {
    expect(readThemeChoice({ getItem: () => 'dark' })).toBe('dark');
    expect(readThemeChoice({ getItem: () => 'neon' })).toBe('auto');
    expect(readThemeChoice({ getItem: () => null })).toBe('auto');
  });

  it('follows the system only in auto mode', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
