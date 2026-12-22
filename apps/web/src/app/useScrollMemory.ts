import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * Opens a page at its top, and at the position it was left at when the user goes back to it.
 * Returns the function that applies the position; to be called once the page is in the document.
 */
export function useScrollMemory(): () => void {
  const { key } = useLocation();
  const type = useNavigationType();
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    // The browser would move the old page before the new one is there.
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = 'auto';
    };
  }, []);

  useLayoutEffect(() => {
    const visited = positions.current;
    // Runs while the page that is left is still in the document.
    return () => {
      visited.set(key, window.scrollY);
    };
  }, [key]);

  return useCallback(() => {
    window.scrollTo(0, type === 'POP' ? (positions.current.get(key) ?? 0) : 0);
  }, [key, type]);
}
