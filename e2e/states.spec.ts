import { expect, type Locator, type Page, test } from '@playwright/test';

/** Hue in degrees and saturation in percent of the text, whatever way the colour is written. */
const colorOf = (locator: Locator) =>
  locator.evaluate((element) => {
    const context = document.createElement('canvas').getContext('2d')!;
    context.fillStyle = getComputedStyle(element).color;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = [...context.getImageData(0, 0, 1, 1).data].map((value) => value / 255);
    const max = Math.max(r, g, b);
    const range = max - Math.min(r, g, b);
    const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    return { hue: range === 0 ? 0 : sector * 60, saturation: max === 0 ? 0 : (range / max) * 100 };
  });

function nameOf({ hue, saturation }: { hue: number; saturation: number }) {
  if (saturation < 35) return 'gray';
  if (hue > 345 || hue < 12) return 'red';
  return hue > 18 && hue < 45 ? 'orange' : `hue ${Math.round(hue)}`;
}

async function expectState(state: Locator, color: 'red' | 'orange' | 'gray') {
  expect.soft(nameOf(await colorOf(state)), `colour of ${state}`).toBe(color);
  // Nobody has to tell colours apart.
  expect.soft(await state.locator('svg').count(), `symbol of ${state}`).toBe(1);
}

const pill = (page: Page, label: string) => page.locator('.status-pill', { hasText: label }).first();

for (const colorScheme of ['light', 'dark'] as const) {
  test(`states look the same on every page, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await expectState(page.getByText('1 überfällig'), 'red');

    await page.goto('/service');
    await expectState(pill(page, 'Überfällig'), 'red');
    await expectState(pill(page, 'Bald fällig'), 'orange');

    await page.goto('/projects');
    await expectState(pill(page, 'Geplant'), 'gray');
  });
}
