import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync('src/styles/tokens.css', 'utf8');

type Tokens = Record<string, string>;
type Rgb = [number, number, number];

/** The custom properties of the first block with this selector. */
function readBlock(selector: string): Tokens {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`no block for ${selector}`);
  const block = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries([...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value!.trim()]));
}

const light = readBlock(':root');
/** A part of the page that is always dark, on a page that may be light. */
const darkPart = { ...light, ...readBlock("[data-theme='dark']") };
const dark = { ...darkPart, ...readBlock(":root[data-theme='dark']") };

/** The colour as it is seen on the surface below it. */
function resolve(tokens: Tokens, name: string, below: Rgb = [255, 255, 255]): Rgb {
  const value = tokens[name];
  if (!value) throw new Error(`${name} is not defined`);
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) return resolve(tokens, reference[1]!, below);
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16)];
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)$/.exec(value);
  if (!rgb) throw new Error(`${name}: ${value} is not a colour`);
  const alpha = Number(rgb[4]) / 100;
  return below.map((channel, i) => Number(rgb[i + 1]) * alpha + channel * (1 - alpha)) as Rgb;
}

const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function contrast(a: Rgb, b: Rgb): number {
  const [bright, deep] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (bright + 0.05) / (deep + 0.05);
}

const TEXT = 4.5;
const GRAPHIC = 3;

const PAGE = ['--bg-content', '--bg-elevated', '--fill'];

/**
 * Every colour with the surfaces it is used on and the contrast WCAG AA asks for. Colours of states are for the page
 * and its lists: on sand, red would be too close to it.
 */
const PAIRS: [colors: string[], surfaces: string[], least: number][] = [
  [['--label', '--label-2'], [...PAGE, '--bg-selected'], TEXT],
  [['--red', '--orange', '--green', '--accent'], PAGE, TEXT],
  [['--label', '--red'], ['--red-fill'], TEXT],
  [['--label', '--green'], ['--green-fill'], TEXT],
  [['--label-3'], ['--bg-content', '--bg-elevated'], TEXT],
  [['--label', '--label-on-stage'], ['--stage'], TEXT],
  [['--label-on-primary'], ['--primary', '--primary-hover'], TEXT],
  [['--label-on-red'], ['--red'], TEXT],
  [['--control-border'], PAGE, GRAPHIC],
  [['--focus'], [...PAGE, '--stage'], GRAPHIC],
  [['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6', '--chart-compare'], ['--bg-content'], GRAPHIC],
  [['--cost-parts', '--cost-service', '--cost-fuel', '--cost-fixed'], ['--bg-content'], GRAPHIC],
];

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('colours in %s', (_, tokens) => {
  it.each(PAIRS.flatMap(([colors, surfaces, least]) => colors.flatMap((color) => surfaces.map((surface) => [color, surface, least] as const))))(
    '%s on %s has %s:1',
    (color, surface, least) => {
      const below = resolve(tokens, surface);
      expect(contrast(resolve(tokens, color, below), below)).toBeGreaterThanOrEqual(least);
    },
  );
});

/** Sidebar and tab bar stay navy on a light page too, and what is on them has the dark colours. */
describe.each([
  ['light', light],
  ['dark', dark],
] as const)('the navigation of a %s page', (_, page) => {
  const bar = resolve(page, '--bar');
  const marked = resolve(page, '--bar-fill-strong', bar);

  it.each(['--label', '--label-2', '--red', '--orange', '--green'])('%s can be read on it', (color) => {
    expect(contrast(resolve(darkPart, color), bar)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(resolve(darkPart, color), marked)).toBeGreaterThanOrEqual(TEXT);
  });

  it('shows the focus', () => {
    expect(contrast(resolve(darkPart, '--focus'), marked)).toBeGreaterThanOrEqual(GRAPHIC);
  });
});
