import { useCallback, useSyncExternalStore } from 'react';

/** Narrow windows, and phones that are held sideways: wide enough for a sidebar, but not high enough. */
const COMPACT_QUERY = '(max-width: 820px), (max-height: 500px) and (pointer: coarse)';

const supported = () => typeof window.matchMedia === 'function';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!supported()) return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => supported() && window.matchMedia(query).matches);
}

/** Whether the app has tab bar and large titles instead of sidebar and toolbar. The styles go by `.shell--compact`. */
export const useCompactLayout = () => useMediaQuery(COMPACT_QUERY);
