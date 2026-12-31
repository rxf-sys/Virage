import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { preloadPages, routes } from '../app/routes';
import type { DueStatus, ExpiringDocument, Reminder } from '../lib/types';
import { EMPTY_COSTS, installMockApi, makeMonths, makeProject, makeReminder, makeVehicle, type MockData } from '../test/mockApi';
import { pretendPhone } from '../test/phone';

beforeAll(preloadPages, 30_000);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const NOW = '2026-12-31T12:00:00';
const daysLeft = (day: string) => Math.round((Date.parse(day) - Date.parse(NOW.slice(0, 10))) / 86_400_000);

const reminder = (id: string, title: string, day: string): Reminder => {
  const left = daysLeft(day);
  const status: DueStatus = left < 0 ? 'overdue' : left <= 30 ? 'soon' : 'ok';
  return makeReminder({ id, title, type: 'other', intervalKm: null, due: { nextDate: day, nextKm: null, daysLeft: left, kmLeft: null, status } });
};

const reminders = [
  reminder('a', 'Bremsflüssigkeit', '2026-10-27'),
  reminder('b', 'Ölwechsel', '2027-01-05'),
  reminder('c', 'Reifenwechsel', '2027-03-20'),
  reminder('d', 'HU / AU', '2028-04-30'),
  makeReminder({ id: 'e', title: 'Haldex', due: { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null, status: 'unknown' } }),
];

const insurance: ExpiringDocument = {
  id: 'd1', vehicleId: 'v1', vehicleLabel: 'Volkswagen Golf VII GTI Performance', vehiclePlate: 'XX-VG 123', kind: 'document', category: 'insurance',
  originalName: 'Police.pdf', mimeType: 'application/pdf', sizeBytes: 1000, expiresOn: '2027-01-04', createdAt: '2026-01-01T10:00:00.000Z', url: '/api/files/d1',
  due: { nextDate: '2027-01-04', nextKm: null, daysLeft: 4, kmLeft: null, status: 'soon' },
};

async function renderGarage({ phone = false, ...data }: MockData & { phone?: boolean } = {}) {
  vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
  if (phone) {
    pretendPhone();
    vi.stubGlobal('IntersectionObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
  }
  installMockApi([makeVehicle()], data);
  render(<App router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  await screen.findByRole('region', { name: 'Fällig' });
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const plain = (element: HTMLElement) => element.textContent!.replaceAll('\u00a0', ' ');
const due = () => within(screen.getByRole('region', { name: 'Fällig' }));
const titles = () => due().getAllByRole('listitem').map((row) => within(row).getAllByRole('link')[0]!.textContent);

describe('GaragePage', () => {
  it('lists what is due in the next months, reminders as well as documents', async () => {
    await renderGarage({ reminders, expiring: [insurance] });
    await waitFor(() => expect(titles()).toEqual(['Bremsflüssigkeit', 'Versicherung endet', 'Ölwechsel', 'Reifenwechsel']));
    expect(plain(due().getByText('1 Termin überfällig').parentElement!)).toBe('1 Termin überfällig, 2 in den nächsten 30 Tagen.');
    expect(due().getByRole('link', { name: 'Benachrichtigungen' }).getAttribute('href')).toBe('/notifications');
    await press(due().getByRole('button', { name: 'Alle 6 Termine bis April 2028' }));
    expect(titles()).toEqual(['Bremsflüssigkeit', 'Versicherung endet', 'Ölwechsel', 'Reifenwechsel', 'HU / AU', 'Haldex']);
    expect(due().queryByRole('button', { name: /^Alle/ })).toBeNull();
  });

  it('only has the next days on phones', async () => {
    await renderGarage({ reminders, expiring: [insurance], phone: true });
    await waitFor(() => expect(titles()).toEqual(['Bremsflüssigkeit', 'Versicherung endet', 'Ölwechsel']));
    expect(due().getByRole('button', { name: 'Alle 6 Termine bis April 2028' })).toBeTruthy();
  });

  it('says so when nothing is due, and where everything else is', async () => {
    await renderGarage({ reminders: [reminder('d', 'HU / AU', '2028-04-30')] });
    expect(await due().findByText('Nichts in den nächsten 30 Tagen oder 1.000 km.')).toBeTruthy();
    expect(due().queryByRole('listitem')).toBeNull();
    await press(due().getByRole('button', { name: 'Ein Termin im April 2028' }));
    expect(titles()).toEqual(['HU / AU']);
  });

  it('tells where reminders come from as long as there are none', async () => {
    await renderGarage();
    expect(await due().findByText('Noch keine Erinnerungen. Lege sie auf der Seite eines Fahrzeugs unter Wartung an.')).toBeTruthy();
  });

  it('shows what was spent and what is being worked on', async () => {
    const month = { serviceCents: 14_900, partsCents: 0, fixedCents: 0, fuelCents: 7_250, totalCents: 22_150 };
    await renderGarage({
      costs: { ...EMPTY_COSTS, totalFuelCents: 9_000, totalCents: 23_900, byYear: [{ year: 2026, ...month }], byMonth: makeMonths('2026-12', { '2026-12': month }), lastTwelveMonths: month },
      projects: [makeProject({ id: 'p1', status: 'done', title: 'Fahrwerk' }), makeProject({ id: 'p2', status: 'planned', title: 'Stage 2' }), makeProject()],
    });
    const sum = await screen.findByText('222 €');
    expect(plain(sum.parentElement!)).toBe('222 € in zwölf Monaten, davon 73 € Kraftstoff.');
    expect(screen.getByRole('region', { name: 'Ausgaben' }).contains(sum)).toBe(true);
    const projects = within(await screen.findByRole('region', { name: 'Projekte' }));
    expect(projects.getAllByRole('listitem').map((row) => plain(row).slice(0, 7))).toEqual(['Stage 1', 'Stage 2']);
    expect(projects.getAllByRole('img', { name: 'Kennzeichen XX-VG 123' })).toHaveLength(2);
  });

  it('has no list of projects when all of them are completed', async () => {
    await renderGarage({ projects: [makeProject({ status: 'done' })] });
    await screen.findByRole('region', { name: 'Ausgaben' });
    expect(screen.queryByRole('region', { name: 'Projekte' })).toBeNull();
  });
});
