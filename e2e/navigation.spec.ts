import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { openScreen, SCREENS } from './screens';

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test('a page opens at its top and is where it was when the user goes back', async ({ page }) => {
  await openScreen(page, SCREENS.find((s) => s.name === 'vehicle build')!);
  await page.evaluate(() => window.scrollTo(0, 600));
  // Without scrolling to the link first, as a tap on it would not either.
  await page.locator('main a[href^="/projects/"]').first().evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole('link', { name: 'Zurück zu Projekte' })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(0);

  await page.goBack();
  await expect(page.getByRole('link', { name: 'Zurück zu Garage' })).toBeVisible();
  await expect.poll(() => scrollY(page)).toBe(600);
});

test('the header with the title and the areas stays at hand while the page moves', async ({ page }) => {
  await openScreen(page, SCREENS.find((s) => s.name === 'vehicle service')!);
  const title = page.getByRole('heading', { level: 1 });
  const before = (await title.boundingBox())!;
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect.poll(() => scrollY(page)).toBe(600);
  expect((await title.boundingBox())!.y).toBe(before.y);
  await page.getByRole('tab', { name: 'Umbau' }).click();
  await expect(page).toHaveURL(/tab=build$/);
});

test('the tab bar covers neither the end of a page nor a field that gets the focus', async ({ page }) => {
  await openScreen(page, SCREENS.find((s) => s.name === 'project')!);
  const bar = (await page.getByRole('navigation', { name: 'Hauptnavigation' }).boundingBox())!;
  const add = page.getByRole('button', { name: 'Teil hinzufügen' });
  await add.focus();
  const button = (await add.boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(bar.y);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.locator('main .page > :last-child').evaluate((el) => el.getBoundingClientRect().bottom);
  expect(last).toBeLessThanOrEqual(bar.y);
});

test('a phone keeps its tab bar when it is held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 852, height: 393 });
  await openScreen(page, SCREENS.find((s) => s.name === 'vehicle overview')!);
  const bar = (await page.locator('.tabbar').boundingBox())!;
  expect(bar.y + bar.height).toBe(393);
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('the sidebar never cuts the name of a vehicle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScreen(page, SCREENS.find((s) => s.name === 'garage')!);
  const name = page.locator('.sidebar').getByText('Golf VII GTI Performance');
  expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the bars of phones meet WCAG AA in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openScreen(page, SCREENS.find((s) => s.name === 'vehicle overview')!);
    // With the page passing below them.
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect.poll(() => scrollY(page)).toBe(300);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });
}

test('the bar of the browser has the colour of the header, whatever appearance is chosen', async ({ page }) => {
  await openScreen(page, SCREENS.find((s) => s.name === 'settings')!);
  const colors = () =>
    page.evaluate(() => {
      const header = getComputedStyle(document.querySelector('.header')!).backgroundColor;
      const bar = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((meta) => !meta.media || matchMedia(meta.media).matches)[0]!;
      const probe = document.createElement('i');
      probe.style.color = bar.content;
      document.body.append(probe);
      const shown = getComputedStyle(probe).color;
      probe.remove();
      return { header, bar: shown };
    });
  const seen = new Set<string>();
  for (const name of ['Hell', 'Dunkel']) {
    await page.getByRole('radio', { name }).click();
    await expect.poll(async () => (await colors()).bar).toBe((await colors()).header);
    seen.add((await colors()).header);
  }
  expect(seen.size).toBe(2);
});

test('the search opens with the keyboard and leads to a tab of a vehicle', async ({ page }) => {
  await openScreen(page, SCREENS.find((s) => s.name === 'live')!);
  await page.keyboard.press('Control+k');
  await page.getByRole('searchbox', { name: 'Suchen' }).fill('golf tanken');
  await expect(page.getByRole('menuitem')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/vehicles\/.+\?tab=service$/);
  await expect(page.locator('.palette')).toHaveCount(0);
});

test('the picture of a vehicle moves from the garage to its page and back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openScreen(page, SCREENS.find((s) => s.name === 'garage')!);
  test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'no view transitions in this browser');
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    const moved: boolean[] = [];
    Object.assign(window, { moved });
    document.startViewTransition = (update) => {
      const transition = start(update);
      void transition.ready.then(() => {
        moved.push(document.getAnimations().some(({ effect }) => (effect as KeyframeEffect).pseudoElement === '::view-transition-group(vehicle-image)'));
      });
      return transition;
    };
  });
  const moved = () => page.evaluate(() => (window as unknown as { moved: boolean[] }).moved);
  await page.getByRole('region', { name: 'Fahrzeuge' }).getByRole('link').first().click();
  await expect.poll(moved).toEqual([true]);
  await page.goBack();
  await expect.poll(moved).toEqual([true, true]);
});
