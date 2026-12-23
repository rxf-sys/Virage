import { expect, test } from '@playwright/test';
import { openScreen, SCREENS } from './screens';

/** Apple's minimum for touch targets; links inside running text are exempt, as in WCAG 2.5.8. */
const MIN_TARGET_PX = 44;

for (const screen of SCREENS) {
  test(`${screen.name} fits the viewport and is usable by touch`, async ({ page }) => {
    await openScreen(page, screen);

    const width = page.viewportSize()!.width;
    // Mobile browsers zoom out to fit content that is too wide, which shows as a wider layout.
    const wide = await page.evaluate((max) => {
      if (Math.max(innerWidth, document.documentElement.scrollWidth) <= max) return [];
      const outside = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > max + 0.5);
      return [`page: ${document.documentElement.scrollWidth}px`, ...outside.map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? '-'}`)].slice(0, 12);
    }, width);
    expect(wide, 'wider than the screen').toEqual([]);

    const small = await page.evaluate((min) => {
      const describe = (el: Element) => {
        const name = (el.getAttribute('aria-label') ?? (el as HTMLElement).innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
        const { width: w, height: h } = el.getBoundingClientRect();
        return `${el.tagName.toLowerCase()}.${el.className || '-'} "${name}" ${Math.round(w)}×${Math.round(h)}`;
      };
      return [...document.querySelectorAll('a, button, input, select, textarea, summary, label[for]')]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          if (box.width <= 1 || box.height <= 1) return false; // hidden or visually hidden
          // React Aria's way to close an overlay with a screen reader sits in a hidden box.
          const parent = el.parentElement!.getBoundingClientRect();
          if (parent.width <= 1 && parent.height <= 1) return false;
          if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') return false;
          if (el.tagName === 'LABEL') return el.classList.contains('btn');
          return true;
        })
        // A checkbox is tapped through its label.
        .map((el) => (el.matches('input[type=checkbox]') ? (el.closest('label') ?? el) : el))
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width < min - 0.5 || box.height < min - 0.5;
        })
        .map(describe);
    }, MIN_TARGET_PX);
    expect(small, 'touch targets below 44 px').toEqual([]);

    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, a.btn, label.btn')]
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && !el.classList.contains('hotspot-marker'))
        .map((el) => `"${el.innerText}" needs ${el.scrollWidth}px, has ${el.clientWidth}px`),
    );
    expect(clipped, 'control labels that do not fit').toEqual([]);

    const zooming = await page.evaluate(() =>
      [...document.querySelectorAll('input:not([type=checkbox]):not([type=file]), select, textarea')]
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => el.id || el.className),
    );
    expect(zooming, 'fields below 16 px make iOS zoom in on focus').toEqual([]);
  });
}

test('list entries leave room for their text on phones', async ({ page }) => {
  test.skip(page.viewportSize()!.width > 720, 'phones only');
  for (const name of ['vehicle service', 'vehicle build', 'vehicle data', 'project', 'parts']) {
    await openScreen(page, SCREENS.find((s) => s.name === name)!);
    const widths = await page.locator('.list__main').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    expect(widths.length).toBeGreaterThan(0);
    expect(Math.min(...widths), name).toBeGreaterThanOrEqual(170);
  }
});
