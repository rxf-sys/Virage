import { expect, test } from '@playwright/test';
import { readIds } from './screens';

// The server has no key here, so this stands in for its answers.
test('a photo of a receipt fills in the form and leaves saving to the user', async ({ page }) => {
  const url = `/vehicles/${readIds().golf}?tab=service`;
  await page.goto(url);
  await page.getByRole('button', { name: 'Tankfüllung eintragen' }).click();
  await expect(page.getByLabel('Betrag')).toBeVisible();
  await expect(page.getByText('Beleg fotografieren')).toHaveCount(0);

  await page.route('**/api/receipts', (route) => route.fulfill({ json: { enabled: true } }));
  await page.route('**/api/receipts/fuel', (route) => route.fulfill({ json: { date: '2026-03-14', volumeMl: 45_230, totalCents: 8137, station: null, mileageKm: null } }));
  await page.goto(url);
  await page.getByRole('button', { name: 'Tankfüllung eintragen' }).click();
  await expect(page.getByText('Beleg fotografieren')).toBeInViewport();
  await page.getByLabel('Beleg fotografieren').setInputFiles({ name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: await page.screenshot({ type: 'jpeg' }) });
  await expect(page.getByLabel('Betrag')).toHaveValue('81,37');
  await expect(page.getByLabel('Menge')).toHaveValue('45,23');
  await expect(page.getByText('Nicht gelesen: Kilometerstand, Tankstelle.')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
