import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('the app starts without a connection and says that the server is missing', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);

  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projekte' })).toBeVisible();
  await expect(page.getByRole('alert').first()).toContainText('Keine Verbindung zum Server.');

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
