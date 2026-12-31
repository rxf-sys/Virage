import { expect, type Request, test } from '@playwright/test';
import { openScreen, SCREENS } from './screens';

/**
 * What the app itself may weigh on a first visit: compressed files and answers, without photos. Headers are left out,
 * because https brings HTTP/2, which sends repeated ones only once.
 */
const GARAGE_BUDGET_BYTES = 230_000;

test('delivers the garage within its budget', async ({ page }) => {
  const requests: Request[] = [];
  page.on('requestfinished', (request) => request.resourceType() !== 'image' && requests.push(request));
  await page.goto('/', { waitUntil: 'networkidle' });
  const sizes = await Promise.all(requests.map((request) => request.sizes()));
  const total = sizes.reduce((sum, { responseBodySize }) => sum + responseBodySize, 0);
  expect(requests.length).toBeGreaterThan(5);
  expect(total).toBeLessThan(GARAGE_BUDGET_BYTES);
});

for (const screen of SCREENS.filter(({ name }) => ['garage', 'vehicle overview', 'vehicle service', 'costs', 'projects'].includes(name))) {
  test(`asks for nothing twice: ${screen.name}`, async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    await openScreen(page, screen);
    expect(asked.length).toBeGreaterThan(5);
    expect(asked.filter((path, i) => asked.indexOf(path) !== i)).toEqual([]);
  });
}

test('asks for the font right away and only once', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (request) => request.resourceType() === 'font' && fonts.push(new URL(request.url()).pathname));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(fonts).toEqual([expect.stringMatching(/^\/assets\/sofia-sans-latin-[\w-]+\.woff2$/)]);
  await expect(page.locator('link[rel=preload][as=font]')).toHaveAttribute('href', fonts[0]!);
});

test('keeps the files of a build and asks for the page again', async ({ page }) => {
  const caching = new Map<string, string | undefined>();
  page.on('response', (response) => caching.set(new URL(response.url()).pathname, response.headers()['cache-control']));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(caching.get('/')).toBe('no-cache');
  const files = [...caching].filter(([path]) => path.startsWith('/assets/'));
  expect(files.length).toBeGreaterThan(5);
  expect(files.filter(([, header]) => !header?.includes('immutable'))).toEqual([]);
});
