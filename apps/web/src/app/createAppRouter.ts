import { createBrowserRouter, type DataRouter, type To } from 'react-router';
import { routes } from './routes';

/** On <html> while the browser has animated the change of the page itself, such as after swiping back on iOS. */
const ANIMATED_CLASS = 'animated-by-browser';

type Navigate = DataRouter['navigate'];

/** Opens other pages with a view transition, wherever the link is. Tabs and filters within a page change at once. */
export function withViewTransitions(router: DataRouter): DataRouter {
  const navigate = ((to: To | number | null, options?: object) => {
    if (typeof to === 'number') return router.navigate(to);
    document.documentElement.classList.remove(ANIMATED_CLASS);
    const path = typeof to === 'string' ? to : to?.pathname;
    const samePage = !path || path.startsWith('?') || path.split(/[?#]/)[0] === router.state.location.pathname;
    return router.navigate(to, { ...options, viewTransition: !samePage });
  }) as Navigate;
  return Object.create(router, { navigate: { value: navigate } }) as DataRouter;
}

export function createAppRouter(): DataRouter {
  window.addEventListener('popstate', (event) => {
    document.documentElement.classList.toggle(ANIMATED_CLASS, event.hasUAVisualTransition);
  });
  return withViewTransitions(createBrowserRouter(routes));
}
