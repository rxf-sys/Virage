import { useCallback, useEffect, useState } from 'react';

export const THEME_CHOICES = ['auto', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_LABELS: Record<ThemeChoice, string> = { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' };

const STORAGE_KEY = 'virage.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function readThemeChoice(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): ThemeChoice {
  const stored = storage?.getItem(STORAGE_KEY);
  return THEME_CHOICES.includes(stored as ThemeChoice) ? (stored as ThemeChoice) : 'auto';
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): 'light' | 'dark' {
  if (choice === 'auto') return systemDark ? 'dark' : 'light';
  return choice;
}

function systemPrefersDark() {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

/** The user's appearance choice; keeps data-theme on <html> and the bar of the browser in sync, also when the system switches. */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(() => readThemeChoice());

  useEffect(() => {
    const apply = () => {
      const root = document.documentElement;
      root.dataset.theme = resolveTheme(choice, systemPrefersDark());
      const headerColor = getComputedStyle(root).getPropertyValue('--stage').trim();
      for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = headerColor;
    };
    apply();
    if (choice !== 'auto' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(DARK_QUERY);
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [choice]);

  const choose = useCallback((next: ThemeChoice) => {
    localStorage.setItem(STORAGE_KEY, next);
    setChoice(next);
  }, []);

  return { choice, choose };
}
