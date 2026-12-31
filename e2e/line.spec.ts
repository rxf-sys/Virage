import { expect, type Page, test } from '@playwright/test';
import type { Reminder, Timeline, TimelineEntry } from '@virage/shared';
import { readIds } from './screens';

const DAY = 86_400_000;
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const LAST_READING = 80_000;
const TITLES = ['Gewindefahrwerk V3', 'Ölwechsel', 'Bremsanlage vorne mit Stahlflexleitungen und Belägen', 'HU/AU', 'Wasserpumpe undicht'];
const KINDS = ['service', 'service', 'part', 'measurement'] as const;

/** Entries of the last nine years, the same every time. */
function timelineOf(count: number): Timeline {
  let seed = 7;
  const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  const start = Date.now() - 9 * 365 * DAY;
  const kmAt = (time: number) => Math.round(20_000 + ((time - start) / (Date.now() - start)) * (LAST_READING - 20_000));
  const entries = Array.from({ length: count }, (_, i): TimelineEntry => {
    const time = start + random() * (Date.now() - start);
    const kind = KINDS[Math.floor(random() * KINDS.length)]!;
    const costCents = kind === 'measurement' ? null : Math.round(random() ** 3 * 300_000);
    return { id: `e${i}`, kind, title: TITLES[i % TITLES.length]!, detail: null, date: dayOf(time), mileageKm: kmAt(time), estimated: false, costCents, path: '/costs' };
  }).sort((a, b) => a.date.localeCompare(b.date));
  const first = entries[0] ? Number(entries[0].date.slice(0, 4)) : Infinity;
  const years = Array.from({ length: Math.max(0, Math.min(9, new Date().getFullYear() - first)) }, (_, i) => ({ year: first + i + 1, mileageKm: kmAt(Date.UTC(first + i + 1, 0, 1)) }));
  return { entries, years, readingDate: dayOf(Date.now()), kmPerMonth: 550 };
}

/** The car of the seed with another past, and with as many dates ahead as there is room for. */
async function openLine(page: Page, timeline: Timeline, { mileage = true, due = true } = {}) {
  const { golf } = readIds();
  await page.route(`**/api/vehicles/${golf}/timeline`, (route) => route.fulfill({ json: timeline }));
  await page.route(`**/api/vehicles/${golf}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), mileageKm: mileage ? LAST_READING : null } });
  });
  await page.route(`**/api/vehicles/${golf}/reminders`, async (route) => {
    const response = await route.fetch();
    const [reminder] = (await response.json()) as [Reminder];
    const json = [-60, -5, 3, 8, 90, 400].map((daysLeft, i): Reminder => {
      const nextDate = dayOf(Date.now() + daysLeft * DAY);
      const status = daysLeft < 0 ? 'overdue' : daysLeft <= 30 ? 'soon' : 'ok';
      return { ...reminder, id: `r${i}`, title: TITLES[i % TITLES.length]!, due: { nextDate, nextKm: null, daysLeft, kmLeft: null, status } };
    });
    await route.fulfill({ response, json: due ? json : [] });
  });
  await page.goto(`/vehicles/${golf}`, { waitUntil: 'networkidle' });
}

/** What stands on the line, as the browser has drawn it. */
const readLine = (page: Page) =>
  page.evaluate(() => {
    const all = (selector: string) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom, name: element.closest('[aria-label]')?.getAttribute('aria-label') ?? element.textContent };
      });
    return {
      stage: all('.line__stage')[0]!,
      drawn: Number(document.querySelector('.line__stage > svg')!.getAttribute('width')),
      texts: all('.odometer, .line__note, .line__fact, .line__label, .line__year-name, .line__now, .line__due, .line__hint'),
      points: all('.line__mark .event, .line__stage > svg circle'),
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

type Box = Awaited<ReturnType<typeof readLine>>['stage'];
const overlap = (a: Box, b: Box) => Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) > 0.5;

for (const [name, count, options] of [
  ['no entries', 0, {}],
  ['neither entries nor dates', 0, { due: false }],
  ['one entry', 1, {}],
  ['200 entries', 200, {}],
  ['200 entries and no odometer reading', 200, { mileage: false }],
] as const) {
  test(`nothing on the line covers anything else with ${name}`, async ({ page }) => {
    const timeline = timelineOf(count);
    if ('mileage' in options) {
      timeline.years = [];
      for (const entry of timeline.entries) entry.mileageKm = null;
    }
    await openLine(page, timeline, options);
    for (const width of [840, 1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect.poll(async () => { const { drawn, stage } = await readLine(page); return Math.abs(drawn - (stage.right - stage.left)); }).toBeLessThan(1);
      const { stage, texts, points, wide } = await readLine(page);
      const at = (box: Box) => `${box.name} at ${Math.round(box.left)}, ${Math.round(box.top)} on ${width} px`;
      const covered = texts.flatMap((text, i) => [...texts.slice(i + 1), ...points].filter((other) => overlap(text, other)).map((other) => `${at(text)} – ${at(other)}`));
      expect.soft(covered).toEqual([]);
      expect.soft(texts.filter(({ left, right, bottom }) => left < stage.left || right > stage.right || bottom > stage.bottom).map(at)).toEqual([]);
      expect.soft(wide).toBe(0);
    }
  });
}

test('the keyboard goes from entry to entry and opens what is behind them', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openLine(page, timelineOf(24));
  const marks = page.getByRole('toolbar', { name: 'Einträge auf der Linie' }).getByRole('button');
  await page.getByRole('link', { name: 'Fahrzeugakte' }).focus();
  // One stop for all entries, however many there are.
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(marks.first()).toBeFocused({ timeout: 100 });
  }).toPass({ timeout: 5_000 });
  await page.keyboard.press('ArrowRight');
  await expect(marks.nth(1)).toBeFocused();
  await expect(marks.nth(1).locator('.tip')).toBeVisible();

  await page.keyboard.press('Enter');
  const details = page.getByRole('dialog');
  await expect(details.getByRole('link').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(marks.nth(1)).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.locator('.line__due').first()).toBeFocused();
});

test('the hint of an entry is never cut off and has the font of the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse or a keyboard');
  await openLine(page, timelineOf(200));
  const marks = page.getByRole('toolbar', { name: 'Einträge auf der Linie' }).getByRole('button');
  for (const width of [840, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await marks.first().focus();
    const count = await marks.count();
    expect(count).toBeGreaterThan(10);
    for (let i = 1; i < count; i++) {
      await page.keyboard.press('ArrowRight');
      await expect.soft(marks.nth(i).locator('.tip')).toBeInViewport({ ratio: 1 });
    }
    const fonts = await marks.last().locator('.tip').evaluate((tip) => [tip, document.body].map((element) => getComputedStyle(element).fontFamily));
    expect(fonts[0]).toBe(fonts[1]);
  }
});

test('the page of a car stays short on phones, however much has happened', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'on phones the line is two lists');
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  const rows = (title: string) => page.getByRole('region', { name: title }).getByRole('listitem');
  await page.goto(`/vehicles/${readIds().golf}`, { waitUntil: 'networkidle' });
  expect(await height()).toBeLessThan(1700);

  const all = timelineOf(200);
  await openLine(page, { ...all, entries: all.entries.slice(-4) });
  await expect(rows('Bisher')).toHaveCount(3);
  const usual = await height();
  await openLine(page, all);
  await expect(rows('Voraus')).toHaveCount(3);
  await expect(rows('Bisher')).toHaveCount(3);
  expect(await height()).toBe(usual);

  // With the insurance of the seed, which ends soon.
  await page.getByRole('button', { name: 'Alle 7 Termine und 200 Einträge' }).click();
  await expect(rows('Voraus')).toHaveCount(7);
  await expect(rows('Bisher')).toHaveCount(200);
});
