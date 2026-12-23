import type { PushMessage } from '@virage/shared';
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

self.addEventListener('push', (event) => {
  const { title, body, path } = event.data!.json() as PushMessage;
  event.waitUntil(self.registration.showNotification(title, { body, icon: '/icons/icon-192.png', data: path }));
});

/** Opens the page in the app that is already running, otherwise in a new one. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data as string, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window' });
      if (!open) return self.clients.openWindow(url);
      // At the same time: the right to focus a window ends shortly after the tap.
      return Promise.all([open.focus(), open.navigate(url)]);
    })(),
  );
});
