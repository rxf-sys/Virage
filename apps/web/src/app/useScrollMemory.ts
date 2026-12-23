import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * Opens a page at its top, and at the position it was left at when the user goes back to it.
 * Returns the function that applies the position, to be called once the page is in the document. What that one
 * returns remembers the position, to be called while the page still is.
 */
export function useScrollMemory(): () => () => void {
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

  // Tabs change the entry in the history without another page.
  const currentKey = useRef(key);
  useLayoutEffect(() => {
    currentKey.current = key;
  }, [key]);

  return useCallback(() => {
    window.scrollTo(0, type === 'POP' ? (positions.current.get(key) ?? 0) : 0);
    return () => {
      positions.current.set(currentKey.current, window.scrollY);
    };
  }, [key, type]);
}
