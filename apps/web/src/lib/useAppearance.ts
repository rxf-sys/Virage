import { useSyncExternalStore } from 'react';

const root = document.documentElement;

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

/** The appearance on screen, for what is not styled by CSS: a canvas has to be painted again when it changes. */
export const useAppearance = () => useSyncExternalStore(subscribe, () => root.dataset.theme);
