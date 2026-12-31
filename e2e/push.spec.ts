import { expect, test } from '@playwright/test';
import { readIds } from './screens';

// The small headless browser never shows notifications, the full one does.
test.use({ serviceWorkers: 'allow', channel: 'chromium' });

type Scope = { registration: ServiceWorkerRegistration; shown: Promise<void> };

test('a notification opens its page in the app', async ({ page, context }) => {
  const path = `/vehicles/${readIds().s3}?tab=service`;
  await context.grantPermissions(['notifications']);
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // Chromium forgets a notification when someone asks for the list while it is being shown, so only ask afterwards.
  await worker.evaluate(() => {
    const scope = self as unknown as Scope;
    const show = scope.registration.showNotification.bind(scope.registration);
    scope.shown = new Promise((resolve, reject) => {
      scope.registration.showNotification = (...args) => show(...args).then(resolve, reject);
    });
  });
  const devtools = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId));
  });
  await devtools.send('ServiceWorker.enable');
  await devtools.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(page.url()).origin,
    registrationId: await registered,
    data: JSON.stringify({ title: 'HU / AU ist bald fällig', body: 'Audi S3 · in 20 Tagen', path }),
  });

  const shown = await worker.evaluate(async () => {
    const scope = self as unknown as Scope;
    await scope.shown;
    return (await scope.registration.getNotifications()).map(({ title, body, data }) => ({ title, body, data: data as unknown }));
  });
  expect(shown).toEqual([{ title: 'HU / AU ist bald fällig', body: 'Audi S3 · in 20 Tagen', data: path }]);

  await worker.evaluate(async () => {
    const scope = self as unknown as Scope;
    const [notification] = await scope.registration.getNotifications();
    self.dispatchEvent(Object.assign(new Event('notificationclick'), { notification, waitUntil: () => undefined }));
  });
  await expect(page).toHaveURL(path);
});
