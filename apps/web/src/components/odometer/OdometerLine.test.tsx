import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { Reminder, StoredFile, Timeline, Vehicle } from '../../lib/types';
import { installMockApi, makeEntry, makeReminder, makeVehicle, type MockData } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { OdometerLine } from './OdometerLine';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const timeline: Timeline = {
  entries: [
    makeEntry({ id: 'purchase', kind: 'purchase', title: 'Kauf', date: '2022-06-18', mileageKm: 42_100, costCents: 2_690_000, path: '/vehicles/v1?tab=build' }),
    makeEntry({ id: 's1', title: 'Inspektion', detail: 'Autohaus Nord', date: '2024-03-02', mileageKm: 58_300, costCents: 42_000 }),
    makeEntry({ id: 'p1', kind: 'part', title: 'Gewindefahrwerk', detail: 'KW V3', date: '2025-04-05', mileageKm: 70_012, estimated: true, costCents: 189_000, path: '/projects/p1' }),
    makeEntry({ id: 'l1', kind: 'measurement', title: 'Vollgas 3. Gang', date: '2026-10-01', mileageKm: 90_000, path: '/logs/l1' }),
  ],
  years: [
    { year: 2023, mileageKm: 46_000 },
    { year: 2024, mileageKm: 56_000 },
    { year: 2025, mileageKm: 68_000 },
    { year: 2026, mileageKm: 84_000 },
  ],
  readingDate: '2026-12-26',
  kmPerMonth: 684,
};

const later = (id: string, title: string, nextDate: string): Reminder =>
  makeReminder({ id, title, type: 'other', intervalKm: null, due: { nextDate, nextKm: null, daysLeft: 200, kmLeft: null, status: 'ok' } });

interface Options extends MockData {
  vehicle?: Partial<Vehicle>;
  documents?: StoredFile[];
  phone?: boolean;
}

function renderLine({ vehicle, documents = [], phone = false, ...data }: Options = {}) {
  if (phone) pretendPhone();
  const car = makeVehicle(vehicle);
  const { calls } = installMockApi([car], { timeline, reminders: [makeReminder()], ...data });
  const onEnterMileage = vi.fn();
  const line = <OdometerLine vehicle={car} documents={documents} onEnterMileage={onEnterMileage} />;
  render(<App router={createMemoryRouter([{ path: '/', element: line }])} />);
  return { calls, onEnterMileage };
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const marks = () => within(screen.getByRole('toolbar', { name: 'Einträge auf der Linie' })).getAllByRole('button');
const names = () => marks().map((mark) => mark.getAttribute('aria-label'));

describe('OdometerLine', () => {
  it('tells the mileage, when it was read and how much is driven', async () => {
    renderLine();
    expect(screen.getByText('98.420').textContent).toBe('98.420 km');
    expect(await screen.findByText('Stand 26.12.2026, rund 680 km im Monat')).toBeTruthy();
  });

  it('tells what is known about driving the car, and nothing else', async () => {
    renderLine({
      costs: {
        year: 2026, byMonth: [], byYear: [], byServiceType: [], byVehicle: [], totalServiceCents: 0, totalPartsCents: 0, totalFixedCents: 0, totalFuelCents: 0, totalCents: 0,
        running: { from: '2025-01-01', to: '2026-12-26', distanceKm: 20_000, serviceCentsPerKm: 4, fixedCentsPerKm: 11.2, fuelCentsPerKm: 14.1 },
      },
    });
    expect((await screen.findByText('je Kilometer')).parentElement!.textContent).toBe('je Kilometer29 ct');
    expect(screen.getByText('Leistung').parentElement!.textContent).toBe('Leistung230 PS');
    expect(screen.queryByText('geschätzter Wert')).toBeNull();
    expect(screen.queryByText('auf 100 km')).toBeNull();
  });

  it('shows every entry with the way to its page', async () => {
    renderLine();
    await waitFor(() => expect(names()).toEqual([
      '18.06.2022, 42.100\u00a0km: Kauf, 26.900\u00a0€',
      '02.03.2024, 58.300\u00a0km: Inspektion, 420\u00a0€',
      '05.04.2025, etwa 70.000\u00a0km: Gewindefahrwerk, 1.890\u00a0€',
      '01.10.2026, 90.000\u00a0km: Vollgas 3. Gang',
    ]));
    await press(marks()[2]!);
    const details = screen.getByRole('dialog', { name: 'Gewindefahrwerk' });
    expect(details.textContent).toContain('KW V3');
    expect(within(details).getByRole('link', { name: 'Gewindefahrwerk' }).getAttribute('href')).toBe('/projects/p1');
  });

  it('can be reduced to one kind of entries, next to the purchase', async () => {
    renderLine();
    await press(await screen.findByRole('button', { name: 'Wartung' }));
    expect(screen.getByRole('button', { name: 'Wartung' }).getAttribute('aria-pressed')).toBe('true');
    expect(names().map((name) => name!.split(': ')[1])).toEqual(['Kauf, 26.900\u00a0€', 'Inspektion, 420\u00a0€']);
  });

  it('gets something done from the road ahead', async () => {
    renderLine();
    await press(await screen.findByRole('button', { name: 'Ölwechsel seit 45 Tagen überfällig' }));
    const details = screen.getByRole('dialog', { name: 'Ölwechsel' });
    expect(details.textContent).toContain('Fällig am 01.11.2026 oder bei 99.000\u00a0km, was zuerst kommt.');
    expect(details.textContent).toContain('zuletzt 01.11.2025 bei 84.000\u00a0km');
    await press(within(details).getByRole('button', { name: 'Erledigt: Ölwechsel' }));
    expect(await screen.findByRole('dialog', { name: 'Ölwechsel erledigt' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Ölwechsel' })).toBeNull();
  });

  it('asks for the first odometer reading', async () => {
    const { onEnterMileage } = renderLine({ vehicle: { mileageKm: null }, timeline: { ...timeline, readingDate: null, kmPerMonth: null } });
    await press(screen.getByRole('button', { name: 'Kilometerstand eintragen' }));
    expect(onEnterMileage).toHaveBeenCalled();
    expect(screen.queryByText(/^Stand/)).toBeNull();
  });

  it('leads to the appointments that are not on the road', async () => {
    const unknown = { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null, status: 'unknown' as const };
    renderLine({ reminders: [makeReminder({ due: unknown, expectedDate: null })] });
    expect((await screen.findByRole('link', { name: 'Ein Termin ohne Datum' })).getAttribute('href')).toBe('/vehicles/v1?tab=service');
  });

  it('says what will be here as long as there is nothing', async () => {
    renderLine({ timeline: { entries: [], years: [], readingDate: null, kmPerMonth: null }, reminders: [] });
    expect(await screen.findByText(/^Noch keine Einträge/)).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'Wartung' })).getAttribute('href')).toBe('/vehicles/v1?tab=service');
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Alles' })).toBeNull();
  });

  describe('on phones', () => {
    const reminders = [makeReminder(), later('r2', 'HU/AU', '2027-07-30'), later('r3', 'Klimaservice', '2027-08-30'), later('r4', 'Haldex', '2027-09-30')];

    it('shows the plate next to the odometer on phones, where the header has no room for it', () => {
    renderLine();
    expect(screen.queryByRole('img', { name: 'Kennzeichen XX-VG 123' })).toBeNull();
    cleanup();
    renderLine({ phone: true });
    expect(screen.getByRole('img', { name: 'Kennzeichen XX-VG 123' })).toBeTruthy();
  });

  it('lists what lies ahead and what was, the next and the last three first', async () => {
      renderLine({ phone: true, reminders });
      const ahead = await screen.findByRole('region', { name: 'Voraus' });
      const past = screen.getByRole('region', { name: 'Bisher' });
      const rows = (region: HTMLElement) => within(region).getAllByRole('listitem').map((row) => row.textContent);
      await waitFor(() => expect(rows(ahead)).toHaveLength(3));
      expect(rows(ahead)[0]).toContain('Ölwechselseit 45 Tagen überfällig');
      expect(rows(past)).toEqual([
        'Vollgas 3. Gang01.10.2026, 90.000\u00a0km',
        'Gewindefahrwerk05.04.2025, etwa 70.000\u00a0km1.890\u00a0€',
        'Inspektion02.03.2024, 58.300\u00a0km420\u00a0€',
      ]);
      await press(screen.getByRole('button', { name: 'Alle 4 Termine und 4 Einträge' }));
      expect(rows(ahead)).toHaveLength(4);
      expect(rows(past).at(-1)).toContain('Kauf');
      await press(screen.getByRole('button', { name: 'Weniger zeigen' }));
      expect(rows(past)).toHaveLength(3);
    });

    it('leads from an entry to its page and from a reminder to the form that completes it', async () => {
      renderLine({ phone: true, reminders });
      expect((await screen.findByRole('link', { name: /Gewindefahrwerk/ })).getAttribute('href')).toBe('/projects/p1');
      await press(await screen.findByRole('button', { name: 'Erledigt: HU/AU' }));
      expect(await screen.findByRole('dialog', { name: 'HU/AU erledigt' })).toBeTruthy();
    });
  });
});
