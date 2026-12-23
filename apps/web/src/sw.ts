import { cleanupOutdatedCaches, matchPrecache, type PrecacheEntry, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] };

/** How long a page may take before the stored one is shown, such as with a VPN that is not connected. */
const PAGE_TIMEOUT_MS = 4000;

// An update takes over at once. Pages of the old build that miss a file then reload themselves, see lib/chunks.ts.
void self.skipWaiting();
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

/** The page comes from the server whenever it answers, so that an update shows up right away. */
registerRoute(
  new NavigationRoute(
    async ({ request }) => {
      try {
        return await fetch(request, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) });
      } catch (error) {
        const stored = await matchPrecache('/index.html');
        if (stored) return stored;
        throw error;
      }
    },
    // Downloads are navigations too.
    { denylist: [/^\/api\//] },
  ),
);
