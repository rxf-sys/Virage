import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { readIds } from './screens';

test('the record becomes one file that works without the server and keeps the plate back', async ({ page, context }, info) => {
  await page.goto(`/vehicles/${readIds().golf}/dossier`);
  const article = page.getByRole('article');
  const plate = await article.locator('dt:text-is("Kennzeichen") + dd').innerText();
  await page.getByLabel('Kennzeichen ausblenden').check();
  await expect(article).not.toContainText(plate);

  await page.getByRole('button', { name: 'Datei erstellen' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Datei speichern' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^volkswagen-golf-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.html$/);
  const file = info.outputPath('record.html');
  await download.saveAs(file);

  const html = fs.readFileSync(file, 'utf8');
  expect(html).not.toContain(plate);
  expect(html).not.toContain(new URL(page.url()).host);
  expect(html).not.toMatch(/<script|\/api\//);

  const opened = await context.newPage();
  const requests: string[] = [];
  const problems: string[] = [];
  opened.on('request', (request) => requests.push(request.url()));
  opened.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await opened.goto(`file://${file}`);
  await expect(opened.getByRole('heading', { level: 1 })).toContainText('Golf');
  const photo = opened.getByRole('img', { name: 'Foto 1' });
  expect(await photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBeGreaterThan(100);
  expect(await opened.locator('.dossier__section h2').first().evaluate((heading) => getComputedStyle(heading).fontWeight)).toBe('700');
  expect(await opened.evaluate(async () => (await document.fonts.load('700 16px "Sofia Sans"')).length), 'the font is part of the file').toBe(1);
  expect(await opened.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(requests.filter((url) => !url.startsWith('data:'))).toEqual([`file://${file}`]);
  expect(problems).toEqual([]);

  // Another choice needs another file.
  await page.getByRole('button', { name: 'Foto 1' }).click();
  await expect(page.getByRole('button', { name: 'Datei erstellen' })).toBeVisible();
  await expect(article.getByRole('img')).toHaveCount(0);
});
