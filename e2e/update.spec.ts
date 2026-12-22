import { expect, test } from '@playwright/test';

/** After an update of the server, a page that is still open asks for files the new build does not have. */
const OLD_FILE = '**/assets/ProjectsPage-*.js';
const missing = { status: 404, contentType: 'application/json', body: '{"error":"Not Found"}' };

test('a page from before an update loads the new version by itself', async ({ page }) => {
  await page.goto('/');
  await page.route(OLD_FILE, (route) => route.fulfill(missing), { times: 1 });
  await page.getByRole('link', { name: 'Projekte' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projekte' })).toBeVisible();
  await expect(page).toHaveURL(/\/projects$/);
});

test('a page that stays unavailable shows a message instead of reloading forever', async ({ page }) => {
  await page.goto('/');
  let loads = 0;
  page.on('framenavigated', () => (loads += 1));
  await page.route(OLD_FILE, (route) => route.fulfill(missing));
  await page.getByRole('link', { name: 'Projekte' }).click();
  await expect(page.getByRole('alert')).toContainText('Ein Teil der App konnte nicht geladen werden.');
  expect(loads).toBeLessThanOrEqual(2);

  await page.getByRole('link', { name: 'Garage' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Garage' })).toBeVisible();
});
