import { dayNumber, textWidth } from './axis';
import { firstDueOn } from './maintenance';
import { formatWholeEuro } from './money';
import type { Timeline, TimelineEntry } from './types';
import type { Upcoming } from './upcoming';

/*
 * The line a car stands on: its odometer on the ground behind it, and in front of it a road that bends upwards.
 * All positions are pixels from the left edge and from the ground downwards; what lies above the ground is negative.
 */

/** Height of the ground above which the road ends just below the upper edge. */
export const GROUND = 326;
const CLIMB = GROUND - 34;
const BEND = 1.62;
/** Room below the ground for the points and the years. */
export const BASEMENT = 192;
/** The same as long as no point hangs down, which is enough for a few lines of text about what is missing. */
const SHALLOW_BASEMENT = 104;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Moves neighbours apart until `gaps[i]` lies between the positions i and i + 1, all of them together by as little as
 * possible. Null if there is not enough room between `min` and `max`.
 */
export function spread(positions: number[], gaps: number[], min: number, max: number): number[] | null {
  let total = 0;
  const offsets = positions.map((_, i) => (total += i === 0 ? 0 : gaps[i - 1]!));
  if (total > max - min) return null;
  // Without the gaps, neighbours that are too close stand in the wrong order. They share the middle of where they belong.
  const blocks: { sum: number; count: number }[] = [];
  for (const [i, position] of positions.entries()) {
    let block = { sum: position - offsets[i]!, count: 1 };
    for (let before = blocks.at(-1); before && before.sum / before.count > block.sum / block.count; before = blocks.at(-1)) {
      blocks.pop();
      block = { sum: before.sum + block.sum, count: before.count + block.count };
    }
    blocks.push(block);
  }
  return blocks
    .flatMap(({ sum, count }) => Array.from({ length: count }, () => sum / count))
    .map((position, i) => Math.min(max - total, Math.max(min, position)) + offsets[i]!);
}

export const EVENT_FILTERS = [
  ['all', 'Alles'],
  ['service', 'Wartung'],
  ['part', 'Umbau'],
  ['measurement', 'Messungen'],
] as const;

export type EventFilter = (typeof EVENT_FILTERS)[number][0];

export interface PastInput {
  /** Oldest first. */
  entries: TimelineEntry[];
  years: Timeline['years'];
  /** Of the car, today. */
  mileageKm: number | null;
  today: string;
  /** Where the first entry stands, and where one of today would. */
  from: number;
  to: number;
  filter: EventFilter;
  /** Every mark can be pressed within a square of that size. */
  target: number;
}

/** One entry, or several of one kind that are too close to each other to be told apart. */
export interface PastMark {
  key: string;
  kind: TimelineEntry['kind'];
  x: number;
  /** The more expensive, the deeper; zero for what has no price. */
  y: number;
  entries: TimelineEntry[];
  costCents: number;
  /** Where it can be pressed. */
  hit: Box;
}

export interface PastLabel {
  key: string;
  text: string;
  amount: string;
  box: Box;
  /** The side of its mark it is on. */
  side: 'left' | 'right';
}

export interface YearMark {
  year: number;
  x: number;
  mileageKm: number | null;
  /** Whether there is room for the text in `box`. */
  named: boolean;
  box: Box;
}

export interface Past {
  marks: PastMark[];
  labels: PastLabel[];
  years: YearMark[];
  /** Where the word for today stands. */
  now: Box;
  /** Room needed below the ground. */
  depth: number;
}

/** Between the last entry and the nose of the car, where today is. */
export const NOSE = 24;
/** Neighbours of one kind that are closer than that become one mark. */
const MERGE_DISTANCE = 15;
const DEEPEST = 128;
/** Enough to tell a cheap entry from one without a price. */
const SHALLOWEST = 17;
/** Between what is pressed above the ground and what is pressed below it. */
const HIT_BORDER = 3;

/** A mark on the ground is pressed above it, which leaves the room below for the others. */
const hitTop = (y: number, target: number) => (y === 0 ? HIT_BORDER - target : Math.max(HIT_BORDER, y - target / 2));

/** By mileage as long as that is known of all entries and tells them apart, else by date. */
function scaleOf({ entries, mileageKm, today, from, to }: PastInput) {
  const scale = (values: number[], now: number) => {
    const start = Math.min(...values);
    const span = Math.max(now, ...values) - start;
    return { span, at: (value: number) => (span > 0 ? from + (Math.min(span, Math.max(0, value - start)) / span) * (to - from) : to) };
  };
  const kms = entries.flatMap((entry) => entry.mileageKm ?? []);
  if (mileageKm !== null && kms.length === entries.length) {
    const { span, at } = scale(kms, mileageKm);
    if (span > 0) return { ofKm: at, ofEntry: (entry: TimelineEntry) => at(entry.mileageKm!) };
  }
  const { at } = scale(entries.map(({ date }) => dayNumber(date)), dayNumber(today));
  return { ofDate: (date: string) => at(dayNumber(date)), ofEntry: (entry: TimelineEntry) => at(dayNumber(entry.date)) };
}

interface Group {
  kind: TimelineEntry['kind'];
  start: number;
  /** Of the most expensive entry. */
  x: number;
  highestCents: number;
  costCents: number;
  entries: TimelineEntry[];
}

function groupUp(entries: TimelineEntry[], xOf: (entry: TimelineEntry) => number, distance: number): Group[] {
  const groups: Group[] = [];
  for (const { entry, x } of entries.map((entry) => ({ entry, x: xOf(entry) })).sort((a, b) => a.x - b.x)) {
    const cents = entry.costCents ?? 0;
    const near = groups.findLast(({ kind }) => kind === entry.kind);
    if (near && x - near.start < distance) {
      near.entries.push(entry);
      near.costCents += cents;
      if (cents > near.highestCents) Object.assign(near, { x, highestCents: cents });
    } else groups.push({ kind: entry.kind, start: x, x, highestCents: cents, costCents: cents, entries: [entry] });
  }
  return groups.sort((a, b) => a.x - b.x);
}

/** What was paid for the car would leave nothing of all other prices. */
const depthOf = ({ kind, costCents }: Group, highestCents: number) =>
  kind === 'purchase' || costCents === 0 ? 0 : Math.max(SHALLOWEST, (costCents / highestCents) * DEEPEST);

const highestOf = (groups: Pick<Group, 'kind' | 'costCents'>[]) =>
  Math.max(0, ...groups.filter(({ kind }) => kind !== 'purchase').map(({ costCents }) => costCents));

/** Merges as few entries as possible, but so many that each mark can be seen and pressed near the place where it belongs. */
function placeMarks(entries: TimelineEntry[], xOf: (entry: TimelineEntry) => number, { from, to, target }: PastInput, highest?: number): PastMark[] {
  for (let distance = MERGE_DISTANCE; ; distance *= 1.5) {
    const groups = groupUp(entries, xOf, distance);
    const deepest = highest ?? highestOf(groups);
    const marks = groups.map((group) => {
      const y = depthOf(group, deepest);
      return { ...group, y, top: hitTop(y, target) };
    });
    const rows = [marks.filter(({ y }) => y === 0), marks.filter(({ y }) => y > 0)].map((row) => {
      // Half of it is enough next to a mark at another height, and keeps the next but one away from this one.
      const gaps = row.slice(1).map(({ top }, i) => (Math.abs(top - row[i]!.top) < target ? target : target / 2));
      return spread(row.map(({ x }) => x), gaps, from, to)?.map((x, i) => ({ ...row[i]!, x, moved: Math.abs(x - row[i]!.x) }));
    });
    const placed = rows.flatMap((row) => row ?? []);
    const fits = placed.length === groups.length && placed.every(({ moved }) => moved <= Math.max(target, distance));
    // Once there is one mark of each kind, nothing more can be merged.
    if (!fits && distance <= to - from) continue;
    return (fits ? placed : marks)
      .sort((a, b) => a.x - b.x)
      .map(({ kind, x, y, top, costCents, entries: merged }) => ({
        key: `${kind}-${merged[0]!.id}`,
        kind,
        x,
        y,
        entries: merged,
        costCents,
        hit: { left: x - target / 2, right: x + target / 2, top, bottom: top + target },
      }));
  }
}

const MAX_TITLE = 30;

/** Ends with a whole word where that is possible. */
const shorten = (title: string) => (title.length <= MAX_TITLE ? title : `${title.slice(0, MAX_TITLE).replace(/[\s,;:–-]+\S*$/, '')}…`);

/** The entry a mark is named after. */
const mainEntry = ({ entries }: Pick<PastMark, 'entries'>) =>
  entries.reduce((most, entry) => ((entry.costCents ?? 0) > (most.costCents ?? 0) ? entry : most));

const LABELS = 6;
const LABEL_HEIGHT = 18;
/** From the middle of a mark to its name. */
const LABEL_DISTANCE = 11;

/** Below the deepest point, or below the word for today. */
const YEAR_TOP = 146;
const SHALLOW_YEAR_TOP = 46;
const YEAR_HEIGHT = 36;
/** From the line of a year to its text and its end. */
const YEAR_TEXT = 6;
const YEAR_WIDTH = 74;

function yearMarks(input: PastInput, scale: ReturnType<typeof scaleOf>, now: Box, top: number): YearMark[] {
  const { entries, years, today, to } = input;
  const first = Number(entries[0]!.date.slice(0, 4));
  const marks = scale.ofKm
    ? years.map(({ year, mileageKm }) => ({ year, mileageKm, x: scale.ofKm(mileageKm) }))
    : Array.from({ length: Number(today.slice(0, 4)) - first }, (_, i) => ({ year: first + i + 1, mileageKm: null, x: scale.ofDate(`${first + i + 1}-01-01`) }));
  let end = to + NOSE / 2;
  return marks
    .toReversed()
    .map((mark) => {
      const box = { left: mark.x + YEAR_TEXT, right: mark.x + YEAR_WIDTH, top, bottom: top + YEAR_HEIGHT };
      const named = box.right <= end && !overlaps(box, now);
      if (named) end = box.left;
      return { ...mark, named, box };
    })
    .toReversed();
}

const NOW_WIDTH = 46;
const NOW_HEIGHT = 20;
const NOW_TOP = 17;
/** To the mark it is next to. */
const NOW_DISTANCE = 6;

/** The word for today stands right below the nose of the car, or as close to that as the marks there allow. */
function placeNow(marks: PastMark[], to: number): Box {
  const inTheWay: Box[] = marks.flatMap(({ x, y }) => [
    { left: x - 3, right: x + 3, top: 0, bottom: y },
    // With the row to its left, where its name can go.
    { left: x - LABEL_DISTANCE - NOW_WIDTH, right: x + 8, top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 },
  ]);
  const ends = [to + NOSE / 2, ...marks.toReversed().map(({ x }) => x - NOW_DISTANCE)].filter((end) => end > to - NOW_WIDTH);
  for (let top = NOW_TOP; ; top += NOW_TOP) {
    const free = ends
      .map((right) => ({ left: right - NOW_WIDTH, right, top, bottom: top + NOW_HEIGHT }))
      .find((box) => !inTheWay.some((other) => overlaps(box, other)));
    // Below the deepest mark there always is one.
    if (free) return free;
  }
}

/** Everything behind the car. No text covers another one or a mark. */
export function layOutPast(input: PastInput): Past {
  const { entries, filter, from, to } = input;
  if (entries.length === 0) return { marks: [], labels: [], years: [], now: placeNow([], to), depth: SHALLOW_BASEMENT };

  const scale = scaleOf(input);
  let marks = placeMarks(entries, scale.ofEntry, input);
  if (filter !== 'all') {
    marks = placeMarks(entries.filter(({ kind }) => kind === filter || kind === 'purchase'), scale.ofEntry, input, highestOf(marks));
  }

  const taken: Box[] = [
    ...marks.map(({ x, y }) => ({ left: x - 8, right: x + 8, top: y - 8, bottom: y + 8 })),
    ...marks.map(({ x, y }) => ({ left: x - 3, right: x + 3, top: 0, bottom: y })),
  ];
  const isFree = (box: Box) => !taken.some((other) => overlaps(box, other));
  const now = placeNow(marks, to);
  // Asks all entries, so that the page below does not move when only one kind is shown.
  const isDeep = entries.some(({ kind, costCents }) => kind !== 'purchase' && !!costCents);
  const years = yearMarks(input, scale, now, isDeep ? YEAR_TOP : SHALLOW_YEAR_TOP);
  taken.push(now, ...years.filter(({ named }) => named).map(({ box }) => box));

  const labels: PastLabel[] = [];
  const byCost = marks.filter(({ y }) => y > 0).sort((a, b) => b.costCents - a.costCents);
  for (const mark of byCost.slice(0, LABELS)) {
    const { key, x, y, entries: merged, costCents } = mark;
    const text = shorten(mainEntry(mark).title) + (merged.length > 1 ? ` und ${merged.length - 1} mehr` : '');
    const amount = formatWholeEuro(costCents);
    const width = textWidth(`${text} ${amount}`);
    const rows = { top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 };
    const label = [
      { side: 'right' as const, box: { ...rows, left: x + LABEL_DISTANCE, right: x + LABEL_DISTANCE + width } },
      { side: 'left' as const, box: { ...rows, left: x - LABEL_DISTANCE - width, right: x - LABEL_DISTANCE } },
    ].find(({ box }) => box.left >= from - 6 && box.right <= to + NOSE / 2 && isFree(box));
    if (!label) continue;
    taken.push(label.box);
    labels.push({ key, text, amount, ...label });
  }
  return { marks, labels, years, now, depth: isDeep ? BASEMENT : SHALLOW_BASEMENT };
}

export interface AheadMark {
  upcoming: Upcoming;
  /** On the road. */
  x: number;
  y: number;
  /** Of its name, which has a row of its own. */
  top: number;
}

export interface Ahead {
  marks: AheadMark[];
  overdue: Pick<AheadMark, 'upcoming' | 'top'>[];
  /** How many are not on the road, as there is no room for them or nobody knows when they are due. */
  more: number;
  /** Room needed below the ground. */
  depth: number;
}

const MAX_AHEAD = 5;
const MAX_OVERDUE = 3;
/** Two lines of text and the distance to the next name. */
const ROW_HEIGHT = 45;
/** What a name needs next to the last mark. */
const NAME_WIDTH = 142;
/** The road covers at least that much time, so that something in two weeks does not look far away. */
const MIN_DAYS = 120;

const roadPoint = (at: number, width: number, s: number, climb = CLIMB) => ({ x: at + (width - at) * s, y: -climb * s ** BEND });

/** Everything in front of the car, which stands at `at`; the road ends at the right edge. */
export function layOutAhead(list: Upcoming[], { at, width, today }: { at: number; width: number; today: string }): Ahead {
  const overdue = list.filter(({ due }) => due.status === 'overdue');
  const planned = list.filter(({ due }) => due.status === 'soon' || due.status === 'ok');
  const next = planned.slice(0, MAX_AHEAD);
  const days = next.map((upcoming) => {
    const day = firstDueOn(upcoming);
    return day === null ? (upcoming.due.status === 'soon' ? 0 : Infinity) : Math.max(0, dayNumber(day) - dayNumber(today));
  });
  const far = Math.max(MIN_DAYS, ...days.filter(Number.isFinite));

  // Shares of the road. The square root gives the next weeks more room than the months after them.
  const end = Math.min(0.75, 1 - NAME_WIDTH / (width - at));
  const gap = Math.min(0.1, end / (next.length + 0.5));
  let before = 0;
  const points = next.map((upcoming, i) => {
    const wanted = Math.sqrt(Math.min(far, days[i]!) / far) * end;
    before = Math.min(end - (next.length - 1 - i) * gap, Math.max(before + (i === 0 ? 0.9 : 1) * gap, wanted));
    return { upcoming, ...roadPoint(at, width, before) };
  });

  let row = -Infinity;
  const marks = points.toReversed().map((point) => {
    row = Math.max(Math.round(point.y) + 9, row + ROW_HEIGHT);
    return { ...point, top: row };
  });
  row = Math.max(14 - ROW_HEIGHT, row);
  const late = overdue.slice(0, MAX_OVERDUE).map((upcoming) => ({ upcoming, top: (row += ROW_HEIGHT) }));
  return {
    marks: marks.toReversed(),
    overdue: late,
    more: list.filter(({ due }) => due.status !== 'done').length - late.length - next.length,
    depth: row + ROW_HEIGHT + 8,
  };
}

const ROAD_STEPS = 48;

/** The road from the car to the right edge, as an SVG path that goes on from the ground. */
export const roadPath = (at: number, width: number, climb = CLIMB) =>
  Array.from({ length: ROAD_STEPS }, (_, i) => roadPoint(at, width, (i + 1) / ROAD_STEPS, climb))
    .map(({ x, y }) => `L${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
