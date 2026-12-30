import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('the app starts without a connection and says that the server is missing', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);

  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projekte' })).toBeVisible();
  await expect(page.getByText(/^Keine Verbindung zum Server\. Du siehst den Stand vom/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/^Keine Verbindung zum Server\./)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the font is kept for the time without a connection', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const kept = await page.evaluate(async () => {
    const stores = await Promise.all((await caches.keys()).map((name) => caches.open(name)));
    const requests = await Promise.all(stores.map((store) => store.keys()));
    return requests.flat().map(({ url }) => new URL(url).pathname);
  });
  expect(kept).toContainEqual(expect.stringMatching(/^\/assets\/sofia-sans-latin-[\w-]+\.woff2$/));
});

test('a fill without a connection reaches the server later', async ({ page, context, request }) => {
  // A vehicle of its own: other tests look at the ones of the seed.
  const vehicle = (await (await request.post('/api/vehicles', { data: { make: 'Volkswagen', model: 'Polo', mileageKm: 5000 } })).json()) as { id: string };
  await page.goto(`/vehicles/${vehicle.id}?tab=service`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByText('Noch keine Tankfüllungen.', { exact: false })).toBeVisible();
  await context.setOffline(true);

  await page.getByRole('button', { name: 'Tankfüllung eintragen' }).click();
  await page.getByLabel('Kilometerstand').fill('5400');
  await page.getByLabel('Menge').fill('41,5');
  await page.getByLabel('Betrag').fill('72,20');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  const waiting = page.getByRole('list', { name: 'Noch nicht übertragen' });
  await expect(waiting).toContainText('41,50 l');

  // The app was closed in the meantime.
  await page.goto('/service');
  await expect(waiting).toContainText('Polo');

  await context.setOffline(false);
  await expect(waiting).toHaveCount(0);
  const log = (await (await request.get(`/api/vehicles/${vehicle.id}/fuel`)).json()) as { entries: unknown[] };
  expect(log.entries).toHaveLength(1);
  await request.delete(`/api/vehicles/${vehicle.id}`);
});
