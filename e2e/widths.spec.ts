import { expect, test } from '@playwright/test';
import { openScreen, SCREENS } from './screens';

/** From the smallest phone to a wide monitor, with the widths on both sides of every change of the layout. */
const WIDTHS = [320, 344, 360, 375, 393, 430, 480, 600, 720, 820, 821, 1024, 1160, 1316, 1440, 1920];

for (const screen of SCREENS.filter((s) => !s.open)) {
  test(`${screen.name} fits every width`, async ({ page }) => {
    await openScreen(page, screen);
    const problems: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const found = await page.evaluate((max) => {
        const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? '-'}`;
        const inFlow = (el: Element) => {
          const { position, display } = getComputedStyle(el);
          return position !== 'absolute' && position !== 'fixed' && position !== 'sticky' && display !== 'none';
        };
        const wide = [document.documentElement.scrollWidth, innerWidth].filter((w) => w > max).map((w) => `page is ${w}px wide`);
        // What stands next to each other must not lie on top of each other.
        const covering = [...document.querySelectorAll('main, main *:not(svg *)')]
          .filter((el) => /flex|grid/.test(getComputedStyle(el).display))
          .flatMap((parent) => {
            const children = [...parent.children].filter(inFlow).map((el) => ({ el, box: el.getBoundingClientRect() }));
            return children.flatMap((a, i) =>
              children.slice(i + 1).filter((b) => {
                const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
                const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
                return x > 1 && y > 1;
              }).map((b) => `${name(a.el)} and ${name(b.el)} overlap`),
            );
          });
        return [...new Set([...wide, ...covering])];
      }, width);
      problems.push(...found.map((text) => `${width}px: ${text}`));
    }
    expect(problems).toEqual([]);
  });
}
