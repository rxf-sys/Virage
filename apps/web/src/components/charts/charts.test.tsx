import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FuelPoint } from '../../lib/fuelTrend';
import type { FuelLog, GarageCosts, PerformanceRun, VehicleValue, VersionSummary } from '../../lib/types';
import { EMPTY_COSTS, makeMonths, makeVersion } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { BuildSection } from './BuildSection';
import { CostSection } from './CostSection';
import { FuelChart, FuelTable } from './FuelChart';
import { FuelSection } from './FuelSection';
import { ValueChart, ValueTable } from './ValueChart';
import { ValueSection } from './ValueSection';

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00'), toFake: ['Date'] }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Without the narrow spaces that numbers are written with. */
const textOf = (element: Element) => element.textContent!.replace(/\s/g, ' ');
/** What is shown next to the marker; the slider itself tells it to screen readers. */
const tip = () => {
  const element = document.querySelector('.chart__tip');
  return element && textOf(element);
};
const press = (key: string) => fireEvent.keyDown(screen.getByRole('slider'), { key });
const section = (name: string) => textOf(screen.getByRole('region', { name }));
const rows = () => within(screen.getByRole('table')).getAllByRole('row').map(textOf);

const NOTHING = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };
const costs: GarageCosts = {
  ...EMPTY_COSTS,
  totalServiceCents: 48_900,
  totalPartsCents: 723_600,
  totalFixedCents: 45_140,
  totalFuelCents: 16_446,
  totalCents: 834_086,
  byMonth: makeMonths('2026-12', {
    '2026-01': { fixedCents: 45_140, fuelCents: 16_446, totalCents: 61_586 },
    '2026-03': { serviceCents: 48_900, totalCents: 48_900 },
  }),
  lastTwelveMonths: { ...NOTHING, serviceCents: 48_900, fixedCents: 45_140, fuelCents: 16_446, totalCents: 110_486 },
  twelveMonthsBefore: { ...NOTHING, partsCents: 723_600, totalCents: 723_600 },
  byYear: [
    { ...NOTHING, year: 2026, serviceCents: 48_900, fixedCents: 45_140, fuelCents: 16_446, totalCents: 110_486 },
    { ...NOTHING, year: 2025, partsCents: 723_600, totalCents: 723_600 },
  ],
};

describe('CostSection', () => {
  it('puts the last twelve months and those before them into a sentence', () => {
    const { rerender } = render(<CostSection title="Kosten" costs={costs} />);
    expect(section('Kosten')).toContain('1.105 € in zwölf Monaten, davon 164 € Kraftstoff. Davor waren es 7.236 €.');
    rerender(<CostSection title="Kosten" costs={{ ...costs, twelveMonthsBefore: NOTHING }} />);
    expect(section('Kosten')).toContain('davon 164 € Kraftstoff.');
    expect(section('Kosten')).not.toContain('Davor');
  });

  it('begins with the years if nothing was spent in the last twelve months, until the other view is chosen', () => {
    const old = { ...costs, byMonth: EMPTY_COSTS.byMonth, lastTwelveMonths: NOTHING, twelveMonthsBefore: NOTHING, byYear: costs.byYear.slice(1) };
    const { rerender } = render(<CostSection title="Kosten" costs={old} />);
    expect(section('Kosten')).toContain('0 € in zwölf Monaten.');
    expect(screen.getByRole('slider', { name: 'Kosten nach Art, Jahre' })).toBeTruthy();
    // The page of another car.
    rerender(<CostSection title="Kosten" costs={costs} />);
    expect(screen.getByRole('slider', { name: 'Kosten nach Art, letzte zwölf Monate' })).toBeTruthy();
    rerender(<CostSection title="Kosten" costs={old} />);
    fireEvent.click(screen.getByRole('radio', { name: '12 Monate' }));
    expect(screen.getByRole('slider', { name: 'Kosten nach Art, letzte zwölf Monate' })).toBeTruthy();
  });

  it('reads out one month after the other with the arrow keys', () => {
    render(<CostSection title="Kosten" costs={costs} />);
    const chart = screen.getByRole('slider', { name: 'Kosten nach Art, letzte zwölf Monate' });
    press('ArrowRight');
    expect(tip()).toBe('Januar 2026Kraftstoff164,46 €Fixkosten451,40 €Summe615,86 €');
    expect(chart.getAttribute('aria-valuetext')!.replace(/\s/g, ' ')).toBe('Januar 2026: Kraftstoff 164,46 €, Fixkosten 451,40 €, Summe 615,86 €');
    press('ArrowRight');
    expect(tip()).toBe('Februar 2026Summe0,00 €');
    press('ArrowLeft');
    press('ArrowLeft');
    expect(tip()).toContain('Januar 2026');
    press('End');
    expect(tip()).toContain('Dezember 2026');
    press('Escape');
    expect(tip()).toBeNull();
  });

  it('starts at the end with the left arrow and forgets the place when it is left', () => {
    render(<CostSection title="Kosten" costs={costs} />);
    press('ArrowLeft');
    expect(tip()).toContain('Dezember 2026');
    fireEvent.blur(screen.getByRole('slider'));
    expect(tip()).toBeNull();
  });

  it('follows the pointer and lets go of a finger only when something else is touched', () => {
    render(<CostSection title="Kosten" costs={costs} />);
    const chart = screen.getByRole('slider');
    fireEvent.pointerMove(chart, { clientX: 700, pointerType: 'mouse' });
    expect(tip()).toContain('Dezember 2026');
    fireEvent.pointerLeave(chart, { pointerType: 'mouse' });
    expect(tip()).toBeNull();
    fireEvent.pointerDown(chart, { clientX: 60, pointerType: 'touch' });
    fireEvent.pointerLeave(chart, { pointerType: 'touch' });
    expect(tip()).toContain('Januar 2026');
    fireEvent.pointerDown(document.body);
    expect(tip()).toBeNull();
  });

  it('switches to the years and to a table with the same numbers', () => {
    render(<CostSection title="Kosten" costs={costs} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Jahre' }));
    expect(screen.getByRole('slider', { name: 'Kosten nach Art, Jahre' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    expect(screen.queryByRole('slider')).toBeNull();
    expect(rows()).toEqual(['JahrFixkostenKraftstoffWartungUmbauSumme', '20250007.2367.236 €', '202645116448901.105 €', 'Zusammen4511644897.2368.341 €']);
    fireEvent.click(screen.getByRole('button', { name: 'Als Diagramm' }));
    expect(screen.getByRole('slider')).toBeTruthy();
  });

  it('names the kinds below the month on phones, where their columns do not fit', () => {
    pretendPhone();
    render(<CostSection title="Kosten" costs={costs} />);
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    expect(rows().slice(0, 3)).toEqual(['MonatSumme', 'Januar 2026Fixkosten 451 €, Kraftstoff 164 €616 €', 'Februar 20260 €']);
    expect(rows().at(-1)).toBe('ZusammenFixkosten 451 €, Kraftstoff 164 €, Wartung 489 €1.105 €');
  });

  it('does the same in a narrow column of a wide screen', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
    render(<CostSection title="Kosten" costs={costs} />);
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    width.mockRestore();
    expect(rows()[0]).toBe('MonatSumme');
  });

  it('names every year as long as there is room, and never two of them with the same text', () => {
    const names = (count: number) => {
      const byYear = Array.from({ length: count }, (_, i) => ({ ...NOTHING, year: 2026 - i, serviceCents: 10_000, totalCents: 10_000 }));
      const { unmount } = render(<CostSection title="Kosten" costs={{ ...costs, byYear }} />);
      fireEvent.click(screen.getByRole('radio', { name: 'Jahre' }));
      const texts = Array.from(document.querySelectorAll('.chart text[text-anchor="middle"]')).map(textOf);
      unmount();
      return texts;
    };
    expect(names(12)).toEqual(['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
    expect(names(28).slice(-3)).toEqual(['24', '25', '26']);
    expect(names(28)).toHaveLength(28);
    // The last year is always named.
    expect(names(60).slice(-3)).toEqual(['22', '24', '26']);
  });

  it('has an axis with round numbers even for months without costs', () => {
    render(<CostSection title="Kosten" costs={{ ...costs, byMonth: EMPTY_COSTS.byMonth }} />);
    expect(Array.from(document.querySelectorAll('.chart text[text-anchor="end"]')).map(textOf)).toEqual(['0', '25', '50', '75', '100']);
  });

  it('asks for the first entry instead of showing empty axes', () => {
    render(<CostSection title="Kosten" costs={EMPTY_COSTS} />);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText(/Noch keine Kosten erfasst/)).toBeTruthy();
  });
});

const fill = (date: string, litres: number, cents: number): FuelPoint => ({
  entryId: date, date, mileageKm: 50_000, station: 'Aral', distanceKm: 500, volumeMl: litres * 1000, totalCents: cents, litresPer100Km: litres / 5,
});
const fills = [
  ...['01', '02', '03', '04'].map((month) => fill(`2025-${month}-15`, 40, 7200)),
  ...['01', '02', '03'].map((month) => fill(`2026-${month}-15`, 45, 7650)),
];
const versions = [makeVersion({ id: 'b', number: 2, label: 'Stage 1', since: '2026-01-01' }), makeVersion({ id: 'a', label: 'Serie' })];

describe('FuelChart', () => {
  it('compares the consumption before and after the last build', () => {
    render(<FuelChart points={fills} versions={versions} measure="consumption" />);
    expect(screen.getByText('Serie: 8,0')).toBeTruthy();
    expect(screen.getByText('Stage 1: 9,0')).toBeTruthy();
  });

  it('shortens a name without room for it', () => {
    const [last, first] = versions as [VersionSummary, VersionSummary];
    render(<FuelChart points={fills} versions={[{ ...last, label: 'Stage 1, Fahrwerk und Bremse' }, first]} measure="consumption" />);
    expect(screen.getByText('Serie: 8,0')).toBeTruthy();
    expect(screen.getByText('V2: 9,0')).toBeTruthy();
  });

  it('does not blame a build for the price of a litre', () => {
    render(<FuelChart points={fills} versions={versions} measure="price" />);
    expect(screen.queryByText(/Serie/)).toBeNull();
  });

  it('reads out a single fill', () => {
    render(<FuelChart points={fills} versions={versions} measure="consumption" />);
    press('ArrowLeft');
    expect(tip()).toBe('9,0 l/100 km15.03.2026, 50.000 km45,00 l zu 1,700 €/l, Aral');
  });

  it('shows the same fills in a table, newest first', () => {
    render(<FuelTable points={fills} measure="cost" />);
    const [head, first] = rows();
    expect(head).toBe('DatumKilometerstandLiterBetrag€ je 100 km');
    expect(first).toBe('15.03.202650.00045,0076,50 €15,30');
  });

  it('tells the rest of a fill below its date on phones', () => {
    pretendPhone();
    render(<FuelTable points={fills} measure="cost" />);
    expect(rows().slice(0, 2)).toEqual(['Datum€ je 100 km', '15.03.202645,00 l für 76,50 € bei 50.000 km15,30']);
  });
});

describe('FuelSection', () => {
  const logOf = (points: FuelPoint[], litres = 8.4): FuelLog => ({
    entries: points.map(({ entryId, date, mileageKm, station, volumeMl, totalCents }) => ({
      id: entryId, vehicleId: 'v1', date, mileageKm, station, volumeMl, totalCents, fullTank: true, notes: null, createdAt: '', updatedAt: '',
    })),
    stats: {
      entryCount: points.length, totalVolumeMl: 0, totalCents: 0, avgLitresPer100Km: points.length > 0 ? litres : null, avgCentsPerLitre: null, centsPerKm: null, distanceKm: 0,
      intervals: points.map(({ entryId, distanceKm, volumeMl, totalCents, litresPer100Km }) => ({ entryId, distanceKm, volumeMl, totalCents, litresPer100Km })),
    },
  });
  const lead = (log: FuelLog, builds: VersionSummary[]) => {
    render(<FuelSection log={log} versions={builds} />);
    return section('Verbrauch');
  };

  it('says what the last build did to the consumption', () => {
    expect(lead(logOf(fills), versions)).toContain('Im Schnitt 8,4 l/100 km. Seit Stage 1 sind es 9,0 statt 8,0.');
  });

  it('says so if it did nothing', () => {
    expect(lead(logOf(fills.map((f) => ({ ...f, volumeMl: 41_000 })), 8.2), versions)).toContain('Im Schnitt 8,2 l/100 km. Daran hat Stage 1 nichts geändert.');
  });

  it('only tells the average without a build', () => {
    expect(lead(logOf(fills), [])).toContain('Im Schnitt 8,4 l/100 km über 7 Tankfüllungen.');
  });

  it('switches to what was paid', () => {
    lead(logOf(fills), versions);
    fireEvent.click(screen.getByRole('radio', { name: 'Literpreis' }));
    expect(screen.getByRole('slider', { name: 'Literpreis je Tankfüllung' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    expect(textOf(screen.getByRole('table'))).toContain('€ je Liter');
  });

  it('asks for the missing fills instead of showing empty axes', () => {
    expect(lead(logOf([]), [])).toContain('Noch keine Tankfüllungen');
    cleanup();
    const one = logOf(fills.slice(0, 1));
    expect(lead({ ...one, stats: logOf([]).stats }, [])).toContain('mindestens zwei volle Tankfüllungen');
    expect(screen.queryByRole('slider')).toBeNull();
  });
});

const value: VehicleValue = {
  purchasePriceCents: 2_500_000,
  purchaseDate: '2024-03-01',
  invested: { purchaseCents: 2_500_000, partsCents: 100_000, serviceCents: 50_000, totalCents: 2_650_000 },
  investedByDay: [
    { date: '2024-03-01', totalCents: 2_500_000 },
    { date: '2025-05-01', totalCents: 2_650_000 },
  ],
  estimates: [{ id: 'e', vehicleId: 'v1', date: '2026-01-01', valueCents: 2_200_000, source: 'DAT', notes: null, investedCents: 2_650_000, createdAt: '' }],
};

describe('ValueChart', () => {
  it('names both lines at their end', () => {
    render(<ValueChart value={value} />);
    expect(textOf(screen.getByText(/Investiert/))).toBe('Investiert 26.500 €');
    expect(textOf(screen.getByText(/Wert/))).toBe('Wert 22.000 €');
  });

  it('reads out the estimates and the price at the start', () => {
    render(<ValueChart value={value} />);
    press('ArrowRight');
    expect(tip()).toBe('25.000 €01.03.2024, Kaufpreis');
    press('ArrowRight');
    expect(tip()).toBe('22.000 €01.01.2026, DATInvestiert bis dahin 26.500 €');
  });

  it('has room for estimates and expenses that still lie ahead', () => {
    const [estimate] = value.estimates;
    const investedByDay = [...value.investedByDay, { date: '2028-01-01', totalCents: 2_700_000 }];
    render(<ValueChart value={{ ...value, investedByDay, estimates: [estimate!, { ...estimate!, id: 'f', date: '2027-06-01' }] }} />);
    const estimates = Array.from(document.querySelectorAll('circle')).map((point) => Number(point.getAttribute('cx')));
    const expenses = [...document.querySelector('.chart__invested')!.getAttribute('d')!.matchAll(/[MH]([\d.]+)/g)].map((match) => Number(match[1]));
    for (const positions of [estimates, expenses]) {
      expect(positions).toEqual(positions.toSorted((a, b) => a - b));
      expect(positions.at(-1)).toBeLessThan(720);
    }
  });

  it('keeps two estimates of the same day and source apart', () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
    const [estimate] = value.estimates;
    render(<ValueTable value={{ ...value, estimates: [estimate!, { ...estimate!, id: 'f', valueCents: 2_100_000 }] }} />);
    expect(complain).not.toHaveBeenCalled();
    complain.mockRestore();
  });

  it('shows the same as a table, newest first', () => {
    render(<ValueTable value={value} />);
    expect(rows()).toEqual(['DatumWertInvestiertDifferenz', '01.01.2026DAT22.000 €26.500 €−4.500 €', '01.03.2024Kaufpreis25.000 €25.000 €±0 €']);
  });
});

describe('ValueSection', () => {
  const lead = (value: VehicleValue) => {
    render(<ValueSection value={value} />, { wrapper: MemoryRouter });
    return section('Wert');
  };

  it('sets the last estimate against what was invested', () => {
    expect(lead(value)).toContain('Zuletzt auf 22.000 € geschätzt (DAT, 01.01.2026). Investiert sind 26.500 €.');
  });

  it('asks for an estimate', () => {
    expect(lead({ ...value, estimates: [] })).toContain('Investiert sind 26.500 €. Was der Wagen wert ist, trägst du unter Umbau ein.');
    expect(screen.getByRole('link', { name: 'Umbau' }).getAttribute('href')).toContain('tab=build');
    expect(screen.getByRole('slider')).toBeTruthy();
  });

  it('has nothing to show without any amount', () => {
    const nothing = { purchaseCents: 0, partsCents: 0, serviceCents: 0, totalCents: 0 };
    expect(lead({ purchasePriceCents: null, purchaseDate: null, invested: nothing, investedByDay: [], estimates: [] })).toContain('Noch kein Kaufpreis mit Datum und kein Schätzwert');
    expect(screen.queryByRole('slider')).toBeNull();
  });
});

describe('BuildSection', () => {
  const run = (seconds: number, maxGapS = 0.2): PerformanceRun => ({ segment: '0-100', seconds, startT: 0, endKmh: 100, maxGapS });
  const [after, before] = versions as [VersionSummary, VersionSummary];
  const rowOf = (from: PerformanceRun, to: PerformanceRun) => {
    render(<BuildSection comparison={{ before, after, runs: [{ segment: '0-100', before: from, after: to }] }} />);
    return textOf(screen.getByRole('listitem'));
  };

  it('names both builds', () => {
    rowOf(run(6.2), run(5.5));
    expect(section('Umbau')).toContain('V2 Stage 1 seit 01.01.2026, im Vergleich zu V1 Serie:');
  });

  it('tells the difference between the times as they are written', () => {
    expect(rowOf(run(6.24), run(5.46))).toBe('0–100 km/h6,2 s V15,5 s V2−0,7 s');
    cleanup();
    expect(rowOf(run(5.5), run(5.8))).toContain('+0,3 s');
    cleanup();
    expect(rowOf(run(5.52), run(5.48))).toContain('±0,0 s');
  });

  it('says which time is only rough', () => {
    expect(rowOf(run(6.2, 0.9), run(5.5))).toContain('etwa 6,2 s V15,5 s V2');
  });
});
