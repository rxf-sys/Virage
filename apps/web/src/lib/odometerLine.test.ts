import { describe, expect, it } from 'vitest';
import { makeReminder } from '../test/mockApi';
import { type Box, layOutAhead, layOutPast, type PastInput, roadPath, spread } from './odometerLine';
import type { Reminder, TimelineEntry } from './types';
import { upcomingOf } from './upcoming';

const entry = (patch: Partial<TimelineEntry> = {}): TimelineEntry => ({
  id: String(Math.random()),
  kind: 'service',
  title: 'Ölwechsel',
  detail: null,
  date: '2024-01-01',
  mileageKm: 60_000,
  estimated: false,
  costCents: 10_000,
  path: '/vehicles/v1?tab=service',
  ...patch,
});
const purchase = entry({ id: 'purchase', kind: 'purchase', title: 'Kauf', date: '2022-01-01', mileageKm: 40_000, costCents: 2_500_000 });

const lay = (entries: TimelineEntry[], patch: Partial<PastInput> = {}) =>
  layOutPast({ entries, years: [], mileageKm: 80_000, today: '2026-01-01', from: 100, to: 700, filter: 'all', target: 24, ...patch });

/** Boxes that only touch do not count, whatever the last digit says. */
const overlap = (a: Box, b: Box) => [b.right - a.left, a.right - b.left, b.bottom - a.top, a.bottom - b.top].every((length) => length > 1e-6);
const collisions = (boxes: Box[]) => boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlap(a, b)).map((b) => [a, b]));

describe('spread', () => {
  it('moves neighbours apart by as little as possible', () => {
    expect(spread([100, 200, 300], [24, 24], 0, 400)).toEqual([100, 200, 300]);
    expect(spread([100, 104], [24], 0, 400)).toEqual([90, 114]);
    expect(spread([100, 100, 100], [10, 30], 0, 400)).toEqual([83.33, 93.33, 123.33].map((x) => expect.closeTo(x, 1)));
  });

  it('stays within the line', () => {
    expect(spread([0, 4], [24], 0, 400)).toEqual([0, 24]);
    expect(spread([396, 400], [24], 0, 400)).toEqual([376, 400]);
    expect(spread([], [], 0, 400)).toEqual([]);
  });

  it('gives up without enough room', () => {
    expect(spread([1, 2, 3], [24, 24], 0, 40)).toBeNull();
  });
});

describe('layOutPast', () => {
  it('puts entries where they are on the odometer', () => {
    const { marks } = lay([purchase, entry({ mileageKm: 50_000 }), entry({ mileageKm: 60_000, kind: 'part' })]);
    expect(marks.map(({ kind, x }) => [kind, x])).toEqual([
      ['purchase', 100],
      ['service', 250],
      ['part', 400],
    ]);
  });

  it('goes by the date as long as a mileage is missing', () => {
    const { marks, years } = lay([purchase, entry({ date: '2024-01-01', mileageKm: null })], { years: [{ year: 2023, mileageKm: 45_000 }] });
    expect(marks.map(({ x }) => Math.round(x))).toEqual([100, 400]);
    expect(years.map(({ year, x, mileageKm }) => [year, Math.round(x), mileageKm])).toEqual([
      [2023, 250, null],
      [2024, 400, null],
      [2025, 550, null],
      [2026, 700, null],
    ]);
    expect(lay([purchase], { mileageKm: null }).marks[0]).toMatchObject({ x: 100 });
  });

  it('copes with a car that has not moved, and with readings that go back', () => {
    expect(lay([entry({ mileageKm: 80_000, date: '2025-07-01' })]).marks[0]!.x).toBe(100);
    expect(lay([entry({ mileageKm: 80_000, date: '2026-01-01' })]).marks[0]!.x).toBe(700);
    const xs = lay([entry({ mileageKm: 60_000 }), entry({ mileageKm: 50_000, kind: 'part' }), entry({ mileageKm: 90_000, kind: 'measurement' })]).marks.map(({ x }) => x);
    expect(xs).toEqual([100, 250, 700]);
  });

  it('says what a point costs by how deep it is; the price of the car is no part of that', () => {
    const { marks } = lay([
      purchase,
      entry({ mileageKm: 50_000, costCents: 200_000, kind: 'part' }),
      entry({ mileageKm: 55_000, costCents: 100_000 }),
      entry({ mileageKm: 60_000, costCents: 500 }),
      entry({ mileageKm: 65_000, costCents: null }),
      entry({ mileageKm: 70_000, costCents: null, kind: 'measurement' }),
    ]);
    expect(marks.map(({ y }) => y)).toEqual([0, 128, 64, 17, 0, 0]);
  });

  it('merges neighbours of one kind, and names the most expensive of them', () => {
    const { marks, labels } = lay(
      [
        purchase,
        entry({ title: 'Domlager', mileageKm: 60_000, kind: 'part', costCents: 17_980 }),
        entry({ title: 'KW Gewindefahrwerk V3', mileageKm: 60_100, kind: 'part', costCents: 189_900 }),
        entry({ title: 'Reifen', mileageKm: 70_000, costCents: 71_200 }),
      ],
      { to: 900 },
    );
    expect(marks.map(({ entries }) => entries.length)).toEqual([1, 2, 1]);
    expect(marks[1]).toMatchObject({ costCents: 207_880 });
    expect(labels.map(({ text, amount }) => [text, amount])).toEqual([
      ['KW Gewindefahrwerk V3 und 1 mehr', '2.079\u00a0€'],
      ['Reifen', '712\u00a0€'],
    ]);
  });

  it('names an entry of today, next to the word for today', () => {
    const { marks, labels, now } = lay([purchase, entry({ mileageKm: 80_000 })]);
    expect(marks.at(-1)).toMatchObject({ x: 700, y: 128 });
    expect(labels.map(({ text, side }) => [text, side])).toEqual([['Ölwechsel', 'left']]);
    // The word stays at the line, left of what hangs down from it.
    expect([now.top, now.right]).toEqual([17, 694]);
  });

  it('has the word for today below a point that hangs down only a little, as the name needs the room next to it', () => {
    const { labels, now } = lay([purchase, entry({ costCents: 500_000 }), entry({ title: 'Birne', mileageKm: 80_000, costCents: 500 })]);
    expect(labels.map(({ text }) => text)).toEqual(['Ölwechsel', 'Birne']);
    expect([now.top, now.right]).toEqual([34, 712]);
  });

  it('keeps the word for today close to the car, however many entries are in the way', () => {
    const entries = [1, 2, 3, 4, 5].map((i) => entry({ id: String(i), mileageKm: 80_000 - i * 1500, kind: i % 2 ? 'part' : 'service' }));
    const { labels, now } = lay([purchase, ...entries.toReversed(), entry({ mileageKm: 80_000 })]);
    expect(now.right).toBeGreaterThan(700 - 60);
    expect(collisions([...labels.map(({ box }) => box), now])).toEqual([]);
  });

  it('leaves out a name there is no room for', () => {
    const { marks, labels } = lay([purchase, entry({ title: 'KW Gewindefahrwerk V3' })], { to: 300 });
    expect([marks.length, labels]).toEqual([2, []]);
  });

  it('shortens long names', () => {
    const [label] = lay([purchase, entry({ title: 'Wasserpumpe undicht, zusammen mit dem Zahnriemen ersetzt' })]).labels;
    expect(label!.text).toBe('Wasserpumpe undicht, zusammen…');
  });

  it('shows one kind on request, next to the purchase and as deep as before', () => {
    const entries = [purchase, entry({ mileageKm: 50_000, kind: 'part', costCents: 200_000 }), entry({ mileageKm: 60_000, costCents: 100_000 }), entry({ mileageKm: 70_000, kind: 'measurement', costCents: null })];
    const shown = (filter: PastInput['filter']) => lay(entries, { filter }).marks.map(({ kind, y }) => [kind, y]);
    expect(shown('service')).toEqual([['purchase', 0], ['service', 64]]);
    expect(shown('part')).toEqual([['purchase', 0], ['part', 128]]);
    expect(shown('measurement')).toEqual([['purchase', 0], ['measurement', 0]]);
  });

  it('takes little room below the ground as long as no point hangs down', () => {
    const years = [{ year: 2024, mileageKm: 50_000 }];
    const scan = entry({ kind: 'measurement', mileageKm: 60_000, costCents: null });
    const room = (entries: TimelineEntry[], filter: PastInput['filter'] = 'all') => {
      const past = lay(entries, { years, filter });
      return [past.years[0]?.box.top, past.depth];
    };
    expect(room([])).toEqual([undefined, 104]);
    expect(room([purchase, scan])).toEqual([46, 104]);
    expect(room([purchase, scan, entry({ mileageKm: 70_000 })])).toEqual([146, 192]);
    // The page below does not move when only one kind is shown.
    expect(room([purchase, scan, entry({ mileageKm: 70_000 })], 'measurement')).toEqual([146, 192]);
  });

  it('names as many years as there is room for, the latest ones first', () => {
    const years = Array.from({ length: 12 }, (_, i) => ({ year: 2014 + i, mileageKm: 40_000 + i * 3000 }));
    const named = (list: typeof years) => lay([purchase], { years: list }).years.filter((year) => year.named).map(({ year }) => year);
    expect(named(years.slice(0, 1))).toEqual([2014]);
    expect(named(years)).toEqual([2015, 2017, 2019, 2021, 2023, 2025]);
  });

  describe.each([
    ['nothing', 0],
    ['one entry', 1],
    ['a few entries', 24],
    ['200 entries', 200],
    ['1,000 entries', 1000],
  ])('with %s', (_, count) => {
    /** The same numbers every time. */
    let seed = 7;
    const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const kinds = ['service', 'service', 'part', 'measurement'] as const;
    const entries = Array.from({ length: count }, () => {
      const at = random();
      const kind = kinds[Math.floor(random() * kinds.length)]!;
      const title = 'Gewindefahrwerk mit Domlagern und Zubehör'.slice(0, 4 + Math.floor(random() * 38));
      const date = new Date(Date.UTC(2017, 0, 1) + at * 9 * 365 * 86_400_000).toISOString().slice(0, 10);
      return entry({ kind, title, date, mileageKm: Math.round(20_000 + at * 60_000), costCents: kind === 'measurement' || random() < 0.2 ? null : Math.round(random() ** 3 * 300_000) });
    }).sort((a, b) => a.date.localeCompare(b.date));
    const years = Array.from({ length: 9 }, (__, i) => ({ year: 2018 + i, mileageKm: 20_000 + (i + 1) * 6_600 }));

    it.each([
      ['by mileage', 80_000, 1204, 24],
      ['by date', null, 1204, 24],
      ['on a small window', 80_000, 760, 24],
      ['on a tablet', 80_000, 944, 44],
    ] as const)('nothing overlaps %s', (__, mileageKm, width, target) => {
      const from = 38;
      const to = Math.round(width * 0.612) - 24;
      for (const filter of ['all', 'service', 'part', 'measurement'] as const) {
        const { marks, labels, years: yearMarks, now } = layOutPast({ entries, years, mileageKm, today: '2026-01-01', from, to, filter, target });
        const kept = entries.filter(({ kind }) => filter === 'all' || kind === filter).length;
        expect(marks.flatMap((mark) => mark.entries)).toHaveLength(kept);
        for (const { x } of marks) expect(x >= from && x <= to).toBe(true);
        const hits = marks.map(({ hit }) => hit);
        for (const [i, { left, right, top, bottom }] of hits.entries()) {
          expect([right - left, bottom - top]).toEqual([expect.closeTo(target), expect.closeTo(target)]);
          const { x, y } = marks[i]!;
          expect(left <= x && x <= right && top <= y && y <= bottom).toBe(true);
        }
        const dots = marks.map(({ x, y }) => ({ left: x - 7, right: x + 7, top: y - 7, bottom: y + 7 }));
        const drops = marks.map(({ x, y }) => ({ left: x - 2, right: x + 2, top: 0, bottom: y }));
        const texts = [...[...labels, ...yearMarks.filter(({ named }) => named)].map(({ box }) => box), now];
        expect(collisions(hits)).toEqual([]);
        expect(collisions(texts)).toEqual([]);
        expect(texts.flatMap((text) => [...dots, ...drops].filter((mark) => overlap(text, mark)))).toEqual([]);
        for (const text of texts) expect(text.left >= from - 8 && text.right <= to + 16).toBe(true);
      }
    });
  });
});

describe('layOutAhead', () => {
  const NO_DUE = { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null };
  const day = (daysLeft: number) => new Date(Date.UTC(2026, 0, 1) + daysLeft * 86_400_000).toISOString().slice(0, 10);
  const inDays = (daysLeft: number): Reminder =>
    makeReminder({
      id: String(daysLeft),
      title: `In ${daysLeft}`,
      due: { ...NO_DUE, nextDate: day(daysLeft), daysLeft, status: daysLeft < 0 ? 'overdue' : daysLeft <= 30 ? 'soon' : 'ok' },
    });
  const ahead = (days: number[], width = 1204) => layOutAhead(upcomingOf(days.map(inDays), []), { at: Math.round(width * 0.612), width, today: '2026-01-01' });

  it('puts what comes next on the road, the later the further away and the higher', () => {
    const { marks } = ahead([400, 10, 130]);
    expect(marks.map(({ upcoming }) => upcoming.title)).toEqual(['In 10', 'In 130', 'In 400']);
    for (const [i, { x, y }] of marks.entries()) {
      expect(x).toBeGreaterThan(marks[i - 1]?.x ?? 737);
      expect(y).toBeLessThan(marks[i - 1]?.y ?? 0);
    }
  });

  it('keeps the names in rows of their own, below each other and next to the today line', () => {
    for (const days of [[], [5], [1, 2, 3, 4, 5], [-60, -5, 1, 2, 3, 100, 480], [-1, -2, -3, -4, -5, 900]]) {
      for (const width of [760, 1204, 1684]) {
        const { marks, overdue, depth } = ahead(days, width);
        const rows = [...marks.toReversed(), ...overdue].map(({ top }) => top);
        for (const [i, top] of rows.entries()) expect(top - (rows[i - 1] ?? -1000)).toBeGreaterThanOrEqual(45);
        for (const { x, y, top } of marks) {
          expect(top).toBeGreaterThan(y);
          expect(width - x).toBeGreaterThan(130);
        }
        for (const { top } of overdue) expect(top).toBeGreaterThan(0);
        for (const top of rows) expect(depth).toBeGreaterThanOrEqual(top + 45);
      }
    }
  });

  it('shows the next five and up to three that are overdue, and counts the rest', () => {
    const { marks, overdue, more } = ahead([-1, -2, -3, -4, 1, 2, 3, 4, 5, 6, 7]);
    expect([marks.length, overdue.length, more]).toEqual([5, 3, 3]);
    expect(overdue.map(({ upcoming }) => upcoming.title)).toEqual(['In -4', 'In -3', 'In -2']);
    expect(ahead([5]).more).toBe(0);
  });

  it('only counts what has no day and no mileage, and places what has no day by its order', () => {
    const at = { at: 737, width: 1204, today: '2026-01-01' };
    const list = upcomingOf(
      [
        makeReminder({ id: 'a', title: 'Offen', due: { ...NO_DUE, status: 'unknown' } }),
        makeReminder({ id: 'b', title: 'Erledigt', due: { ...NO_DUE, status: 'done' } }),
        makeReminder({ id: 'c', title: 'Irgendwann', due: { ...NO_DUE, nextKm: 90_000, kmLeft: 9000, status: 'ok' } }),
        makeReminder({ id: 'd', title: 'Bald', due: { ...NO_DUE, nextKm: 81_000, kmLeft: 500, status: 'soon' } }),
        inDays(100),
      ],
      [],
    );
    const { marks, more } = layOutAhead(list, at);
    expect(marks.map(({ upcoming }) => upcoming.title)).toEqual(['Bald', 'In 100', 'Irgendwann']);
    expect(more).toBe(1);
  });
});

describe('roadPath', () => {
  it('goes from the car up to the right edge', () => {
    const path = roadPath(600, 1000, 58);
    expect(path).toMatch(/^L608\.3 -0\.1L/);
    expect(path).toMatch(/L1000\.0 -58\.0$/);
  });
});
