import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

const MIN_WIDTH = 240;
const usable = (width: number) => Math.max(MIN_WIDTH, Math.floor(width));

/** Tracks the width of an element without padding, from the first frame on; stays at `initial` where there is no layout. */
export function useElementWidth<T extends HTMLElement>(initial = 720): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    // The observer reports for the first time after a frame, in which the content would be as wide as `initial`.
    setWidth(usable(element.clientWidth));
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(usable(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
