import { expect, type Page, test } from '@playwright/test';
import { readIds } from './screens';

const overlays = (page: Page) => page.locator('[role="dialog"], [role="alertdialog"], [role="menu"]');

test('sheets, menus and questions close with Escape and give the focus back', async ({ page }) => {
  await page.goto(`/vehicles/${readIds().golf}?tab=service`);
  const add = page.getByRole('button', { name: 'Wartung eintragen' });
  await add.click();
  const sheet = page.getByRole('dialog', { name: 'Wartung eintragen' });
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(overlays(page)).toHaveCount(0);
  await expect(add).toBeFocused();

  const more = page.getByRole('button', { name: /^Aktionen für/ }).last();
  await more.click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overlays(page)).toHaveCount(0);
  await expect(more).toBeFocused();
});

test('the page stands still below a sheet on iOS without breaking the security policy', async ({ page }) => {
  // React Aria recognises iOS by the platform and then adds a style of its own.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'iPhone' });
    Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
  });
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto(`/vehicles/${readIds().golf}?tab=service`);
  await page.getByRole('button', { name: 'Wartung eintragen' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.shell')!).overscrollBehaviorY)).toBe('contain');
  expect(blocked).toEqual([]);
});
