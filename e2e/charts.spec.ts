import { expect, type Page, test } from '@playwright/test';
import { openScreen, readIds, SCREENS } from './screens';

const plots = (page: Page) => page.getByRole('slider');
const openLog = (page: Page) => openScreen(page, SCREENS.find((s) => s.name === 'log')!);

/** The area of the first plot, scrolled into view. */
async function plotArea(page: Page) {
  const area = page.locator('.u-over').first();
  await area.scrollIntoViewIfNeeded();
  return (await area.boundingBox())!;
}

test('all plots of a recording show the values of the same moment', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await openLog(page);
  await expect(plots(page).first()).toHaveAttribute('aria-valuetext', /^Max: /);
  const area = await plotArea(page);
  await page.mouse.move(area.x + area.width / 2, area.y + 40);
  await expect(plots(page).first()).toHaveAttribute('aria-valuetext', /^\d.* s: .*\/min$/);
  const moments = await plots(page).evaluateAll((all) => all.map((plot) => plot.getAttribute('aria-valuetext')!.split(':')[0]));
  expect(moments.length).toBeGreaterThan(1);
  expect(new Set(moments).size).toBe(1);
});

test('dragging over a plot zooms all of them, a double click shows everything again', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await openLog(page);
  const all = await plots(page).last().getAttribute('aria-valuemax');
  const area = await plotArea(page);
  await page.mouse.move(area.x + area.width * 0.2, area.y + 40);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.4, area.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Alles zeigen' })).toBeVisible();
  expect(Number(await plots(page).last().getAttribute('aria-valuemax'))).toBeCloseTo(Number(all) * 0.4, 0);

  await page.mouse.dblclick(area.x + area.width / 2, area.y + 40);
  await expect(page.getByRole('button', { name: 'Alles zeigen' })).toHaveCount(0);
  await expect(plots(page).last()).toHaveAttribute('aria-valuemax', all!);
});

test('the keyboard moves the crosshair and zooms', async ({ page }) => {
  await openLog(page);
  const plot = plots(page).first();
  await plot.focus();
  await page.keyboard.press('Home');
  await expect(plot).toHaveAttribute('aria-valuetext', /^0 s: /);
  await page.keyboard.press('ArrowRight');
  await expect(plot).not.toHaveAttribute('aria-valuetext', /^0 s: /);
  await page.keyboard.press('+');
  await expect(page.getByRole('button', { name: 'Alles zeigen' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Alles zeigen' })).toHaveCount(0);
});

test('a finger moves the crosshair without zooming', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await openLog(page);
  const area = await plotArea(page);
  await page.touchscreen.tap(area.x + area.width / 2, area.y + 40);
  await expect(plots(page).first()).toHaveAttribute('aria-valuetext', /^\d.* s: /);
  await expect(page.getByRole('button', { name: 'Alles zeigen' })).toHaveCount(0);
});

test('a comparison shows the difference next to the values', async ({ page }) => {
  await openLog(page);
  await page.getByLabel('Vergleichen mit').selectOption({ index: 1 });
  const caption = page.locator('.log-chart__caption', { has: page.locator('.log-chart__delta') }).first();
  await expect(caption.locator('.log-chart__delta')).toHaveText(/^[+−]\d/);
  const outer = (await caption.boundingBox())!;
  const badge = (await caption.locator('.log-chart__delta').boundingBox())!;
  expect(badge.x).toBeGreaterThan(outer.x);
  expect(badge.y).toBeGreaterThanOrEqual(outer.y - 1);
  expect(badge.y + badge.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
});

test('the tables behind the charts of a car show every column', async ({ page, isMobile }) => {
  const { golf } = readIds();
  await page.route(`**/api/vehicles/${golf}/value`, async (route) => {
    const response = await route.fetch();
    const value = (await response.json()) as { estimates: { source: string | null }[] };
    for (const estimate of value.estimates) estimate.source = 'DAT-Gutachten beim Autohaus';
    await route.fulfill({ response, json: value });
  });
  await page.goto(`/vehicles/${golf}`, { waitUntil: 'networkidle' });
  const asTable = page.getByRole('button', { name: 'Als Tabelle' });
  for (const [figure, name] of [
    ['Kosten', 'Kosten nach Art'],
    ['Verbrauch', 'Tankfüllungen'],
    ['Wert', 'Schätzwerte'],
  ] as const) {
    // On phones, one chart at a time.
    if (isMobile) await page.getByRole('radiogroup', { name: 'Auswertung' }).getByText(figure).click();
    await asTable.first().click();
    const table = page.getByRole('region', { name });
    for (const width of isMobile ? [360, 393] : [1000, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect.soft(await table.evaluate((element) => element.scrollWidth - element.clientWidth), `${name} at ${width} px`).toBe(0);
    }
  }
});

test('charts that are added have the right width from the start', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/live');
  // Every width a chart is drawn with, also when it is only for one frame.
  await page.evaluate(() => {
    const widths: number[] = [];
    Object.assign(window, { chartWidths: widths });
    const drawn = new ResizeObserver((entries) => widths.push(...entries.map(({ target }) => target.getBoundingClientRect().width)));
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((change) => [...change.addedNodes])) {
        if (node instanceof HTMLElement && node.matches('.uplot')) drawn.observe(node);
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Simulator starten' }).click();
  await page.getByRole('combobox', { name: 'Dashboard' }).selectOption('Rennstrecke');
  await expect(page.locator('.uplot').first()).toBeVisible();
  const read = () => page.evaluate(() => (window as unknown as { chartWidths: number[] }).chartWidths);
  await expect.poll(async () => (await read()).length).toBeGreaterThan(0);
  const widths = await read();
  expect(Math.max(...widths)).toBeLessThanOrEqual(393);
});

test('the labels of a chart are drawn again when the font arrives after them', async ({ page }) => {
  let deliver = () => {};
  const delivered = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route('**/*.woff2', async (route) => {
    await delivered;
    await route.continue();
  });
  await page.goto(SCREENS.find((s) => s.name === 'log')!.url(readIds()), { waitUntil: 'commit' });
  const picture = () => page.locator('.uplot canvas').first().evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect(page.locator('.uplot canvas').first()).toBeVisible();
  // Two pictures in a row that are the same: nothing else draws any more.
  await expect.poll(async () => (await picture()) === (await picture())).toBe(true);
  const before = await picture();
  deliver();
  await expect.poll(picture).not.toBe(before);
});
