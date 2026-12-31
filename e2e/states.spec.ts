import { expect, type Locator, type Page, test } from '@playwright/test';
import { readIds } from './screens';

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

async function expectState(words: Locator, color: 'red' | 'orange' | 'gray', symbol = words.locator('svg')) {
  expect.soft(nameOf(await colorOf(words)), `colour of ${words}`).toBe(color);
  // Nobody has to tell colours apart.
  expect.soft(await symbol.count(), `symbol of ${words}`).toBe(1);
}

const pill = (page: Page, label: string) => page.locator('.status-pill', { hasText: label }).first();

/** Something that is due has its symbol in front of the row. */
async function expectDue(page: Page, title: string, when: RegExp, color: 'red' | 'orange' | 'gray') {
  const row = page.locator('.upcoming').getByRole('listitem').filter({ hasText: title });
  const symbol = row.locator('.upcoming__sign');
  await expectState(row.getByText(when), color, symbol.locator('svg'));
  expect.soft(nameOf(await colorOf(symbol)), `colour of ${symbol}`).toBe(color);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`states look the same on every page, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const { golf, project } = readIds();
    await page.goto('/');
    await expectDue(page, 'Bremsflüssigkeit', /^seit \d+ Tagen überfällig$/, 'red');
    await expectDue(page, 'Ölwechsel', /^in \d+ Tagen/, 'orange');

    await page.goto(`/vehicles/${golf}?tab=service`);
    await expectDue(page, 'Bremsflüssigkeit', /^seit \d+ Tagen überfällig$/, 'red');
    await expectDue(page, 'HU/AU', /^\d\d\.\d\d\.\d{4}$/, 'gray');

    await page.goto(`/vehicles/${golf}?tab=data`);
    await expectState(pill(page, 'Bald fällig'), 'orange');

    await page.goto(`/projects/${project}`);
    await expectState(pill(page, 'Ausgebaut'), 'gray');
  });
}
