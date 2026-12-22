import { useEffect } from 'react';

/**
 * Reloads when the user comes back to an already open page: after switching apps or tabs,
 * or when the browser restores the page from its back/forward cache (common on iOS).
 */
export function useReloadOnReturn(reload: () => void) {
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reload();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [reload]);
}
