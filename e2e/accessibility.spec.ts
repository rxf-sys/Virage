import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openScreen, SCREENS } from './screens';

for (const theme of ['light', 'dark']) {
  for (const screen of SCREENS) {
    test(`${screen.name} meets WCAG AA in ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('virage.theme', t), theme);
      await openScreen(page, screen);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const summary = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} – ${n.any[0]?.message ?? v.help}`));
      expect(summary).toEqual([]);
    });
  }
}
