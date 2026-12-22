import { focusManager, QueryClient } from '@tanstack/react-query';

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
      queries: { retry: false, networkMode: 'always' },
    },
  });
