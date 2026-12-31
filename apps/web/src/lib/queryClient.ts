import { focusManager, QueryClient } from '@tanstack/react-query';
import { ConnectionError } from './api';

// Data is often changed on another device while a page stays open here, so everything on screen
// reloads when the user comes back: after switching apps or tabs, or when the browser restores
// the page from its back/forward cache (common on iOS).
focusManager.setEventListener((onFocus) => {
  const onVisibility = () => onFocus();
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) onFocus();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pageshow', onPageShow);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pageshow', onPageShow);
  };
});

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      // The server is on the home network: failures show at once with a retry button,
      // and the browser's idea of being offline (no internet) does not matter.
      // Everything seen stays in memory, because it may be all there is once the connection is lost.
      // Parts of a page that appear one after the other share what the first of them has loaded.
      queries: { retry: false, networkMode: 'always', gcTime: Infinity, staleTime: 2000, refetchOnWindowFocus: 'always' },
    },
  });

/** The error to show for a query. A lost connection is no news while there is older data; the notice above the page tells about it. */
export const queryError = ({ data, error }: { data?: unknown; error: Error | null }) => (error instanceof ConnectionError && data !== undefined ? null : error);
