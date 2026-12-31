import type { CodingScan, ControlUnit, PerformanceSegment } from '@virage/shared';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { EMPTY_COSTS, installMockApi, makeLog, makePart, makeProject, makeReminder, makeVehicle, makeVersion } from '../test/mockApi';
import { App } from './App';
import { RouteError } from './RouteError';
import { preloadPages, routes } from './routes';

// jsdom has no canvas. What the plots do is tested in a browser, see e2e/charts.spec.ts.
vi.mock('../components/logs/plot', () => ({
  plotData: vi.fn(),
  createPlot: () => ({ cursor: {}, destroy: vi.fn(), setSize: vi.fn(), setData: vi.fn(), setScale: vi.fn(), setCursor: vi.fn(), valToPos: () => 0 }),
}));

function renderAt(path: string) {
  return render(<App router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

// Compiling a page takes longer than the queries below wait on a busy machine.
beforeAll(preloadPages, 30_000);

/** Opens the "…" menu with this name and chooses an entry. */
async function choose(menu: string | RegExp, entry: string) {
  fireEvent.click(await screen.findByRole('button', { name: menu }));
  await act(async () => {
    fireEvent.click(screen.getByRole('menuitem', { name: entry }));
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  // Entries and data kept for the time without a connection.
  localStorage.clear();
});

/** The next general inspection of a vehicle. */
const inspection = (vehicleId: string) =>
  makeReminder({ id: `hu-${vehicleId}`, vehicleId, type: 'hu', title: 'HU/AU', due: { nextDate: '2028-04-30', nextKm: null, daysLeft: 480, kmLeft: null, status: 'ok' } });

describe('App shell', () => {
  it('finds vehicles and their pages with the search', async () => {
    installMockApi([makeVehicle()], { projects: [makeProject()] });
    renderAt('/live');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const field = await screen.findByRole('searchbox', { name: 'Suchen' });
    expect(await screen.findByRole('menuitem', { name: /Golf VII/ })).toBeTruthy();
    fireEvent.change(field, { target: { value: 'golf tanken' } });
    const [hit, ...others] = screen.getAllByRole('menuitem');
    expect(others).toEqual([]);
    expect(hit!.getAttribute('href')).toBe('/vehicles/v1?tab=service');
    fireEvent.change(field, { target: { value: 'xyz' } });
    expect(await screen.findByText(/Nichts gefunden/)).toBeTruthy();
  });

  it('navigates via the sidebar', async () => {
    installMockApi();
    renderAt('/');
    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Live-Daten' }));
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Live-Daten' })).toBeTruthy();
  });

  it('shows the server status from the health endpoint', async () => {
    installMockApi();
    renderAt('/');
    expect(await screen.findByText('Server verbunden')).toBeTruthy();
  });

  it('lists the vehicles in the sidebar and switches the appearance', async () => {
    installMockApi([makeVehicle()]);
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' });
    const vehicleLink = await within(nav).findByRole('link', { name: 'Golf VII GTI Performance' });
    expect(vehicleLink.getAttribute('href')).toBe('/vehicles/v1');
    expect(vehicleLink.querySelector('.car-icon')).not.toBeNull();

    expect(within(nav).getByRole('radio', { name: 'Automatisch' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(nav).getByRole('radio', { name: 'Dunkel' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('virage.theme')).toBe('dark');
    fireEvent.click(within(nav).getByRole('radio', { name: 'Hell' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    localStorage.removeItem('virage.theme');
  });

  it('has a tab bar on phones and the settings on a page of their own', async () => {
    installMockApi([makeVehicle()], { auth: { required: true, authenticated: true, hasPasskeys: true } });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('IntersectionObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
    renderAt('/vehicles/v1');
    expect(await screen.findByRole('link', { name: 'Zurück zu Garage' })).toBeTruthy();
    const tabs = within(screen.getByRole('navigation', { name: 'Hauptnavigation' }));
    expect(tabs.getAllByRole('link').map((link) => link.textContent)).toEqual(['Garage', 'Projekte', 'Wartung', 'Live', 'Einstellungen']);
    expect(tabs.getByRole('link', { name: 'Garage' }).getAttribute('aria-current')).toBe('true');

    await act(async () => {
      fireEvent.click(tabs.getByRole('link', { name: 'Einstellungen' }));
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Einstellungen' })).toBeTruthy();
    expect(screen.getByText('Server verbunden')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Dunkel' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    localStorage.removeItem('virage.theme');
    expect(screen.getByRole('link', { name: /^Zugang/ }).getAttribute('href')).toBe('/access');
  });

  it('shows a not-found page for unknown routes', async () => {
    installMockApi();
    renderAt('/does-not-exist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Diese Seite gibt es nicht' })).toBeTruthy();
  });
});

describe('Without a connection', () => {
  const comeBack = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));

  it('keeps entries on the device and sends them once the server is back', async () => {
    const { calls, vehicles, network } = installMockApi([makeVehicle({ mileageKm: 98_000 })]);
    renderAt('/vehicles/v1');
    await screen.findByRole('button', { name: 'Aktionen für das Fahrzeug' });
    // The last request of the page starts after the button is there; without its answer the page would show an error of its own.
    await waitFor(() => expect(calls.some((c) => c.url === '/api/vehicles/v1/files')).toBe(true));
    network.down = true;
    await choose('Aktionen für das Fahrzeug', 'Kilometerstand eintragen');
    const field = await screen.findByLabelText('Kilometerstand', { selector: 'input' });
    fireEvent.change(field, { target: { value: '97.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    expect(await screen.findByText(/Bekannt sind schon 98.000 km/)).toBeTruthy();
    fireEvent.change(field, { target: { value: '98.400' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    });

    const waiting = await screen.findByRole('list', { name: 'Noch nicht übertragen' });
    expect(waiting.textContent).toContain('98.400 km');
    expect(await screen.findByText(/^Keine Verbindung zum Server\./)).toBeTruthy();
    expect(vehicles[0]!.mileageKm).toBe(98_000);

    network.down = false;
    await comeBack();
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Noch nicht übertragen' })).toBeNull());
    expect(calls.filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', url: '/api/vehicles/v1/mileage', body: { mileageKm: 98_400 } }]);
    expect(await screen.findByText('98.400 km')).toBeTruthy();
    expect(screen.queryByText(/^Keine Verbindung zum Server\./)).toBeNull();
  });

  it('shows the data last seen when the app starts', async () => {
    const { network } = installMockApi([makeVehicle()]);
    const { unmount } = renderAt('/');
    await screen.findByRole('heading', { name: /Golf VII/ });
    await waitFor(() => expect(localStorage.getItem('virage.snapshot')).not.toBeNull(), { timeout: 3000 });
    unmount();
    network.down = true;
    renderAt('/');
    expect(await screen.findByText(/^Keine Verbindung zum Server\. Du siehst den Stand vom \d\d\.\d\d\.\d{4}, \d\d:\d\d\.$/)).toBeTruthy();
    expect(await screen.findByRole('heading', { name: /Golf VII/ })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Data', () => {
  const comeBack = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')));

  it('shows changes made elsewhere when the user comes back to the page', async () => {
    const { vehicles } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1');
    await screen.findByRole('heading', { level: 1, name: /Golf VII/ });
    vehicles[0]!.model = 'Golf VIII';
    await comeBack();
    expect(await screen.findByRole('heading', { level: 1, name: /Golf VIII/ })).toBeTruthy();
  });

  it('keeps showing the page when reloading its data fails', async () => {
    const { network } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1');
    await screen.findByRole('heading', { level: 1, name: /Golf VII/ });
    network.down = true;
    await comeBack();
    expect((await screen.findAllByText(/^Keine Verbindung zum Server\./)).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 1, name: /Golf VII/ })).toBeTruthy();
  });

  it('starts the edit form with the current data, not with a copy from before', async () => {
    const { vehicles } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1');
    const edit = await screen.findByRole('link', { name: 'Bearbeiten' });
    vehicles[0]!.model = 'Golf VIII';
    fireEvent.click(edit);
    expect(((await screen.findByLabelText(/^Modell/)) as HTMLInputElement).value).toBe('Golf VIII');
  });
});

describe('Notifications', () => {
  const devices = [{ id: 'd1', name: 'iPhone', endpoint: 'https://web.push.apple.com/a', createdAt: '2026-12-01T10:00:00.000Z' }];

  it('says what is missing for notifications, and lets devices be tested and removed', async () => {
    const { calls } = installMockApi([makeVehicle()], { push: { publicKey: 'AAAA', devices } });
    renderAt('/notifications');
    expect(await screen.findByText('Eingeschaltet am 01.12.2026')).toBeTruthy();
    expect(await screen.findByText(/brauchen eine Adresse mit https/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Auf diesem Gerät einschalten' })).toBeNull();
    await choose('Aktionen für das Gerät iPhone', 'Test senden');
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', url: '/api/push/devices/d1/test', body: undefined }));
  });

  it('turns the calendar on and shows its address', async () => {
    installMockApi([makeVehicle()]);
    renderAt('/notifications');
    fireEvent.click(await screen.findByRole('button', { name: 'Kalender einschalten' }));
    const address = (await screen.findByLabelText('Adresse')) as HTMLInputElement;
    expect(address.value).toBe(`${location.origin}/api/calendar/secret/virage.ics`);
    expect(screen.getByRole('link', { name: 'Abonnieren' }).getAttribute('href')).toBe(`webcal://${location.host}/api/calendar/secret/virage.ics`);
  });
});

describe('Fixed costs', () => {
  it('suggests the tax from the data of the car and shows the costs per year and kilometre', async () => {
    const running = { from: '2026-01-01', to: '2026-12-01', distanceKm: 10_000, fuelCentsPerKm: 11, serviceCentsPerKm: 3, fixedCentsPerKm: 6 };
    const { calls } = installMockApi([makeVehicle({ fuelType: 'petrol', displacementCcm: 1984, co2GPerKm: 139 })], {
      costs: { ...EMPTY_COSTS, totalServiceCents: 30_000, totalFixedCents: 60_000, totalCents: 90_000, running },
    });
    renderAt('/vehicles/v1?tab=service');
    expect(await screen.findByText(/^Kfz-Steuer nach den Fahrzeugdaten: 128,00\s€ im Jahr/)).toBeTruthy();
    expect(await screen.findByText('0,20 €/km')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Fixkosten eintragen' }));
    fireEvent.change(screen.getByLabelText('Art'), { target: { value: 'tax' } });
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('128,00');
    fireEvent.change(screen.getByLabelText('Erste Zahlung'), { target: { value: '2022-06-18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    expect(await screen.findByText('seit 18.06.2022')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      kind: 'tax', title: 'Kfz-Steuer', amountCents: 12_800, intervalMonths: 12, startsOn: '2022-06-18', endsOn: null, notes: null,
    });
    expect(screen.queryByText(/^Kfz-Steuer nach den Fahrzeugdaten/)).toBeNull();
  });
});

describe('Errors', () => {
  it('keeps the navigation when a page crashes', async () => {
    installMockApi();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const layout = routes[0]!.children![0]!;
    const Crashing = () => {
      throw new Error('Unerwarteter Wert');
    };
    const router = createMemoryRouter([
      { ...routes[0], children: [{ ...layout, children: [{ ErrorBoundary: RouteError, children: [{ index: true, Component: Crashing }] }] }] } as RouteObject,
    ]);
    render(<App router={router} />);
    expect((await screen.findByRole('alert')).textContent).toContain('Unerwarteter Wert');
    expect(screen.getByRole('link', { name: 'Projekte' })).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe('Garage', () => {
  it('shows an empty state without vehicles', async () => {
    installMockApi();
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Noch keine Fahrzeuge' })).toBeTruthy();
  });

  it('shows every vehicle with what is known about it: plate, mileage and power', async () => {
    const other = makeVehicle({ id: 'v2', make: 'Audi', model: 'S3', variant: null, licensePlate: null, mileageKm: null, powerKw: 228 });
    installMockApi([makeVehicle(), other], { reminders: [inspection('v1')] });
    renderAt('/');
    const lineup = within(await screen.findByRole('region', { name: 'Fahrzeuge' }));
    expect(lineup.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Golf VII GTI Performance', 'S3']);
    expect(lineup.getByText('98.420 km, 230 PS')).toBeTruthy();
    expect(lineup.getByText('310 PS')).toBeTruthy();
    expect(lineup.getByRole('link', { name: 'S3' }).getAttribute('href')).toBe('/vehicles/v2');
    const [plate, ...more] = lineup.getAllByRole('img');
    expect(more).toEqual([]);
    expect(plate!.getAttribute('aria-label')).toBe('Kennzeichen XX-VG 123');
    await waitFor(() => expect(plate!.title).toBe('HU bis 04/2028'));
  });

  it('shows the picture of the owner instead of the drawing', async () => {
    installMockApi([makeVehicle({ sideViewFileId: 'f1' }), makeVehicle({ id: 'v2', coverFileId: 'f2' })]);
    renderAt('/');
    const lineup = await screen.findByRole('region', { name: 'Fahrzeuge' });
    expect([...lineup.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([expect.stringContaining('f1')]);
    expect(lineup.querySelectorAll('svg.car')).toHaveLength(1);
  });

  it('counts fuel among the expenses of the year and says how much it is', async () => {
    const year = new Date().getFullYear();
    const thisYear = { year, serviceCents: 14_900, partsCents: 0, fixedCents: 0, fuelCents: 7_250, totalCents: 22_150 };
    installMockApi([makeVehicle()], { costs: { ...EMPTY_COSTS, totalFuelCents: 9_000, totalCents: 23_900, byYear: [thisYear] } });
    renderAt('/');
    const metric = (await screen.findByText(`Ausgaben ${year}`)).parentElement!;
    await waitFor(() => expect(metric.textContent).toMatch(/221,50\s€davon 72,50\s€ Kraftstoff$/));
  });

  it('shows the expenses of all years in one without fuel', async () => {
    installMockApi([makeVehicle()], { costs: { ...EMPTY_COSTS, totalServiceCents: 14_900, totalCents: 14_900 } });
    renderAt('/');
    const metric = (await screen.findByText(`Ausgaben ${new Date().getFullYear()}`)).parentElement!;
    await waitFor(() => expect(metric.textContent).toMatch(/0,00\s€149,00\s€ insgesamt$/));
  });
});

describe('License plates', () => {
  it('name the vehicle in lists across all of them, for screen readers together with its name', async () => {
    installMockApi([makeVehicle()], { reminders: [makeReminder(), makeReminder({ id: 'r2', title: 'Reifen', vehicleId: 'v2', vehicleLabel: 'Audi S3', vehiclePlate: null })] });
    renderAt('/service');
    const link = await screen.findByRole('link', { name: 'Kennzeichen XX-VG 123, Volkswagen Golf VII GTI Performance' });
    expect(link.getAttribute('href')).toBe('/vehicles/v1');
    // Without a plate, the name does it.
    expect(screen.getByRole('link', { name: 'Audi S3' }).textContent).toBe('Audi S3');
  });

  it('stand next to the name of a vehicle instead of among its facts', async () => {
    installMockApi([makeVehicle({ colorName: 'Tornadorot' })], { reminders: [inspection('v1')] });
    renderAt('/vehicles/v1');
    const header = (await screen.findByRole('heading', { level: 1, name: 'Golf VII GTI Performance' })).closest('header')!;
    const plate = within(header).getByRole('img', { name: 'Kennzeichen XX-VG 123' });
    await waitFor(() => expect(plate.title).toBe('HU bis 04/2028'));
    expect(within(header).getByText('Volkswagen · CHHA · Tornadorot')).toBeTruthy();
  });
});

describe('Vehicle form', () => {
  it('shows validation errors and does not submit', async () => {
    const { calls } = installMockApi();
    renderAt('/vehicles/new');
    fireEvent.click(await screen.findByRole('button', { name: 'Fahrzeug anlegen' }));
    expect(screen.getByText('Bitte die Marke angeben.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('creates a vehicle and opens its page', async () => {
    const { calls } = installMockApi();
    renderAt('/vehicles/new');
    fireEvent.change(await screen.findByLabelText('Marke *'), { target: { value: 'Audi' } });
    fireEvent.change(screen.getByLabelText('Modell *'), { target: { value: 'A3' } });
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '121.050' } });
    fireEvent.change(screen.getByLabelText('Karosserie'), { target: { value: 'saloon' } });
    fireEvent.change(screen.getByLabelText('Länge (mm)'), { target: { value: '4.458' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Fahrzeug anlegen' }));
    });
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toMatchObject({ make: 'Audi', model: 'A3', mileageKm: 121050, variant: null, bodyType: 'saloon', lengthMm: 4458 });
    expect(await screen.findByRole('heading', { level: 2, name: 'Stammdaten' })).toBeTruthy();
  });
});

describe('Projects', () => {
  it('groups projects by status with their totals', async () => {
    installMockApi([makeVehicle()], {
      projects: [
        makeProject({ partCount: 2, totalCents: 94_900, spentCents: 89_900 }),
        makeProject({ id: 'p2', title: 'Fahrwerk', status: 'planned' }),
      ],
    });
    renderAt('/projects');
    expect(await screen.findByRole('heading', { name: 'Stage 1' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /In Arbeit/ })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /Geplant/ })).toBeTruthy();
    expect(screen.getByText(/2 Teile · 949,00/)).toBeTruthy();
  });

  it('creates a project for the preselected vehicle with a parsed budget', async () => {
    const { calls } = installMockApi([makeVehicle(), makeVehicle({ id: 'v2', model: 'Polo' })]);
    renderAt('/projects/new?vehicle=v2');
    fireEvent.change(await screen.findByLabelText('Titel *'), { target: { value: 'Stage 1' } });
    fireEvent.change(screen.getByLabelText('Budget'), { target: { value: '1.500,00' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Projekt anlegen' }));
    });
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.url).toBe('/api/vehicles/v2/projects');
    expect(post?.body).toEqual({ title: 'Stage 1', description: null, budgetCents: 150_000 });
  });

  it('adds a part and announces the version created on completion', async () => {
    const { calls } = installMockApi([makeVehicle()], { projects: [makeProject()] });
    renderAt('/projects/p1');
    fireEvent.click(await screen.findByRole('button', { name: 'Teil hinzufügen' }));
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Downpipe' } });
    fireEvent.change(screen.getByLabelText('Stückpreis'), { target: { value: '899,90' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ name: 'Downpipe', priceCents: 89_990, quantity: 1 });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Abgeschlossen' }));
    });
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ status: 'done' });
    expect(await screen.findByText(/Version V2 „Stage 1“ gespeichert/)).toBeTruthy();
  });
});

describe('Versions', () => {
  it('lists versions and the change log on the vehicle page', async () => {
    installMockApi([makeVehicle()], {
      versions: [makeVersion({ id: 'ver2', number: 2, label: 'Stage 1' }), makeVersion()],
      changes: [
        {
          id: 'c1',
          vehicleId: 'v1',
          entity: 'part',
          entityId: 'x',
          action: 'update',
          label: 'Downpipe',
          diff: { status: ['ordered', 'installed'] },
          createdAt: '2026-12-16T09:30:00.000Z',
        },
      ],
    });
    renderAt('/vehicles/v1');
    const buildTab = await screen.findByRole('tab', { name: 'Umbau' });
    expect(screen.getByRole('tab', { name: 'Übersicht' }).getAttribute('aria-selected')).toBe('true');
    await act(async () => {
      fireEvent.click(buildTab);
    });
    expect(buildTab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Stage 1')).toBeTruthy();
    expect(await screen.findByText('Downpipe: Verbaut')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aktionen für V2' }));
    expect(screen.getByRole('menuitem', { name: 'Was ist neu seit V1?' }).getAttribute('href')).toBe('/vehicles/v1/compare?from=ver1&to=ver2');
  });

  it('shows spec changes and parts in the comparison', async () => {
    installMockApi([makeVehicle()], {
      versions: [makeVersion()],
      comparison: {
        from: { id: 'ver1', number: 1, label: 'Serie', createdAt: '2026-12-01T10:00:00.000Z' },
        to: { id: 'current', number: null, label: 'Aktueller Stand', createdAt: null },
        diff: {
          vehicle: { powerKw: [169, 221] },
          partsAdded: [
            { id: 'a', name: 'Downpipe', brand: 'Milltek', partNumber: null, category: 'exhaust', priceCents: 89_900, quantity: 1, projectId: 'p1' },
          ],
          partsRemoved: [],
          partsChanged: [],
          costDeltaCents: 89_900,
        },
      },
    });
    renderAt('/vehicles/v1/compare');
    expect(await screen.findByText('+52 kW')).toBeTruthy();
    expect(screen.getByText('169 kW')).toBeTruthy();
    expect(screen.getByText('221 kW')).toBeTruthy();
    expect(screen.getByText('Downpipe')).toBeTruthy();
    expect(screen.getByText(/\+899,00/)).toBeTruthy();
  });
});

describe('Maintenance', () => {
  it('shows urgent reminders across vehicles and the costs', async () => {
    installMockApi([makeVehicle()], {
      reminders: [makeReminder(), makeReminder({ id: 'r2', title: 'HU / AU', due: { nextDate: '2028-05-01', nextKm: null, daysLeft: 500, kmLeft: null, status: 'ok' } })],
      costs: {
        ...EMPTY_COSTS, totalServiceCents: 14_900, totalPartsCents: 89_900, totalFuelCents: 7_250, totalCents: 112_050,
        byYear: [{ year: 2026, serviceCents: 14_900, partsCents: 89_900, fixedCents: 0, fuelCents: 7_250, totalCents: 112_050 }],
        byServiceType: [{ type: 'oil', cents: 14_900 }],
      },
    });
    renderAt('/service');
    expect(await screen.findByText('1 Termin braucht Aufmerksamkeit.')).toBeTruthy();
    expect(screen.getByText(/seit 45 Tagen überfällig · noch 580 km/)).toBeTruthy();
    expect(screen.getByText('Weitere Erinnerungen (1)')).toBeTruthy();
    const costs = await screen.findByRole('region', { name: 'Kosten' });
    expect(within(costs).getByText('Gesamt').parentElement!.textContent).toMatch(/^Gesamt1\.120,50\s€$/);
    expect(within(costs).getAllByText('Kraftstoff')[0]!.parentElement!.textContent).toMatch(/^Kraftstoff72,50\s€$/);
    const [year] = within(within(costs).getByRole('list', { name: 'Kosten pro Jahr' })).getAllByRole('listitem');
    expect(year!.textContent).toMatch(/^20261\.120,50\s€ \(Teile 899,00\s€, Wartung 149,00\s€, Kraftstoff 72,50\s€, Fixkosten 0,00\s€\)$/);
  });

  it('records a service entry for a vehicle with a default title', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1?tab=service');
    const open = await screen.findByRole('button', { name: 'Wartung eintragen' });
    await act(async () => {
      fireEvent.click(open);
    });
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '98.500' } });
    fireEvent.change(screen.getByLabelText('Kosten', { selector: 'input' }), { target: { value: '149,00' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    });
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.url).toBe('/api/vehicles/v1/service');
    expect(post?.body).toEqual({
      id: expect.any(String),
      type: 'oil',
      title: 'Ölwechsel',
      date: '2026-12-01',
      mileageKm: 98500,
      costCents: 14_900,
      workshop: null,
      notes: null,
      fileId: null,
    });
  });
});

describe('Document expiry', () => {
  const doc = {
    id: 'd1',
    vehicleId: 'v1',
    kind: 'document' as const,
    category: 'insurance' as const,
    originalName: 'versicherung.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    expiresOn: null,
    due: null,
    createdAt: '2026-12-01T10:00:00Z',
    url: '/api/files/d1',
  };

  it('sets an expiry date on a document', async () => {
    const { calls } = installMockApi([makeVehicle()], { files: [doc] });
    renderAt('/vehicles/v1?tab=documents');
    await choose('Aktionen für versicherung.pdf', 'Ablaufdatum festlegen');
    fireEvent.change(screen.getByLabelText('Gültig bis'), { target: { value: '2027-03-31' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    });
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch?.url).toBe('/api/files/d1');
    expect(patch?.body).toEqual({ expiresOn: '2027-03-31' });
  });

  it('lists documents that expire soon under due items', async () => {
    installMockApi([makeVehicle()], {
      expiring: [
        {
          ...doc,
          expiresOn: '2026-12-31',
          vehicleLabel: 'Golf VII GTI',
          vehiclePlate: null,
          due: { nextDate: '2026-12-31', nextKm: null, daysLeft: 15, kmLeft: null, status: 'soon' },
        },
      ],
    });
    renderAt('/service');
    expect(await screen.findByText('Versicherung: versicherung.pdf')).toBeTruthy();
    expect(screen.getByText('1 Termin braucht Aufmerksamkeit.')).toBeTruthy();
  });
});

describe('Performance runs', () => {
  const run = (segment: PerformanceSegment, seconds: number, maxGapS = 0.2) => ({ segment, seconds, startT: 12.4, endKmh: 100, maxGapS });

  it('compares the best times per version on the measuring logs tab', async () => {
    installMockApi([makeVehicle()], {
      versions: [makeVersion()],
      logs: [
        makeLog({ id: 'l1', title: 'Serie Vollgas', versionId: 'ver1', performance: [run('0-100', 6.42), run('100-200', 15.8, 1)] }),
        makeLog({ id: 'l2', title: 'Ohne', versionId: null, performance: [run('0-100', 5.91)] }),
      ],
    });
    renderAt('/vehicles/v1?tab=logs');
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows[1]!.textContent).toMatch(/V1 · Serie6,42 s–15,80 s \(grob\)–/);
    expect(rows[2]!.textContent).toMatch(/Ohne Version5,91 s–––/);
  });

  it('shows the runs of a log', async () => {
    installMockApi([makeVehicle()], { logs: [makeLog({ performance: [run('0-100', 6.42)] })] });
    renderAt('/logs/l1');
    expect(await screen.findByText('6,42 s')).toBeTruthy();
    expect(screen.getByText('0–100 km/h')).toBeTruthy();
    expect(screen.getByText('ab 12,4 s')).toBeTruthy();
  });
});

describe('Fault history', () => {
  it('shows read-outs and clears on the data tab', async () => {
    installMockApi([makeVehicle()], {
      faultScans: [
        { id: 'fs2', vehicleId: 'v1', action: 'clear', milOn: false, stored: [], pending: [], readiness: null, freezeFrame: null, monitorTests: null, source: null, createdAt: '2026-12-16T12:05:00.000Z' },
        { id: 'fs1', vehicleId: 'v1', action: 'read', milOn: true, stored: ['P0299'], pending: [], readiness: null, freezeFrame: null, monitorTests: null, source: null, createdAt: '2026-12-16T12:00:00.000Z' },
      ],
    });
    renderAt('/vehicles/v1?tab=data');
    expect(await screen.findByText('Ladedruck zu niedrig (Underboost)')).toBeTruthy();
    expect(screen.getByText('Fehlerspeicher gelöscht')).toBeTruthy();
  });
});

describe('Codings', () => {
  const unit = (address: string, name: string, coding: string | null): ControlUnit => ({
    address, name, coding, partNumber: coding && '5Q0 937 084', component: coding && 'BCM H28 0151', subsystems: [],
  });
  const scan = (id: string, scannedAt: string, units: ControlUnit[]): CodingScan => ({
    id, vehicleId: 'v1', versionId: null, scannedAt, mileageKm: 70_000, originalName: 'scan.txt', units, createdAt: '2026-12-01T00:00:00.000Z',
  });
  const codingScans = [
    scan('c3', '2026-12-15T10:00:00', [unit('01', 'Motor', '0020'), unit('09', 'Bordnetz', '0100005086'), unit('5F', 'Radio', null)]),
    scan('c2', '2026-06-06T10:00:00', [unit('01', 'Motor', '0010'), unit('09', 'Bordnetz', '0100081086'), unit('5F', 'Radio', '0101')]),
    scan('c1', '2026-01-02T10:00:00', [unit('09', 'Bordnetz', '0100081086'), unit('5F', 'Radio', '0101')]),
  ];

  it('lists the scans with the number of changed control units', async () => {
    installMockApi([makeVehicle()], { codingScans });
    renderAt('/vehicles/v1?tab=data');
    const list = within(await screen.findByRole('list', { name: 'Auto-Scans' }));
    expect(list.getByText('Auto-Scan vom 15.12.2026')).toBeTruthy();
    expect(list.getByText('3 Steuergeräte geändert seit dem vorigen Scan')).toBeTruthy();
    expect(list.getByText('Ein Steuergerät geändert seit dem vorigen Scan')).toBeTruthy();
    expect(list.getByText('Erster Scan')).toBeTruthy();
  });

  it('shows what has changed, byte by byte, since the scan before or another one', async () => {
    installMockApi([makeVehicle()], { codingScans });
    renderAt('/vehicles/v1/codings/c3');
    const changes = async () => within(await screen.findByRole('list', { name: 'Änderungen' })).getAllByRole('listitem').map((item) => item.textContent);
    expect(await changes()).toEqual([
      '01MotorCodierung: 0010 → 0020',
      '09BordnetzCodierung, Byte 2: 08 → 00 (Bit 3 aus)Codierung, Byte 3: 10 → 50 (Bit 6 an)',
      '5FRadioWar nicht erreichbar',
    ]);
    fireEvent.change(screen.getByLabelText('Vergleichen mit'), { target: { value: 'c1' } });
    expect((await changes())[0]).toBe('01MotorNeu im Scan');
  });
});

describe('Wish list', () => {
  const wish = {
    id: 'w1',
    vehicleId: 'v1',
    name: 'Downpipe',
    brand: 'Milltek',
    category: 'exhaust' as const,
    url: 'https://example.com/downpipe',
    priceCents: 89_900,
    quantity: 1,
    priority: 'high' as const,
    notes: null,
    createdAt: '2026-12-16T10:00:00Z',
    updatedAt: '2026-12-16T10:00:00Z',
  };

  it('shows totals against the budget and moves a wish into a project', async () => {
    const { calls } = installMockApi([makeVehicle()], {
      projects: [makeProject({ id: 'p1', title: 'Abgasanlage', status: 'active' })],
      wishlist: { items: [wish], budgetCents: 50_000, totalCents: 89_900, unpricedCount: 0 },
    });
    renderAt('/vehicles/v1?tab=build');
    expect(await screen.findByText('Downpipe')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Zum Händler' }).getAttribute('href')).toBe('https://example.com/downpipe');
    expect(screen.getByText(/399,00\s€ drüber/)).toBeTruthy();
    await choose('Aktionen für Downpipe', 'In „Abgasanlage“ übernehmen');
    expect(calls.find((c) => c.url === '/api/wishlist/w1/move')?.body).toEqual({ projectId: 'p1' });
  });

  it('adds a wish with price and dealer link', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1?tab=build');
    const open = await screen.findByRole('button', { name: 'Wunsch hinzufügen' });
    await act(async () => {
      fireEvent.click(open);
    });
    fireEvent.change(screen.getByLabelText('Teil'), { target: { value: 'Felgen' } });
    fireEvent.change(screen.getByLabelText('Preis', { selector: 'input' }), { target: { value: '450' } });
    fireEvent.change(screen.getByLabelText('Anzahl'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Link zum Händler'), { target: { value: 'https://example.com/felgen' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    });
    expect(calls.find((c) => c.method === 'POST' && c.url === '/api/vehicles/v1/wishlist')?.body).toEqual({
      name: 'Felgen',
      brand: null,
      category: 'other',
      priceCents: 45_000,
      quantity: 4,
      url: 'https://example.com/felgen',
      priority: 'medium',
      notes: null,
    });
  });
});

describe('Value tracking', () => {
  it('compares the latest estimate with the invested sum and records a new one', async () => {
    const { calls } = installMockApi([makeVehicle()], {
      value: {
        purchasePriceCents: 2_500_000,
        purchaseDate: '2024-03-01',
        invested: { purchaseCents: 2_500_000, partsCents: 189_000, serviceCents: 14_900, totalCents: 2_703_900 },
        investedByDay: [{ date: '2024-03-01', totalCents: 2_500_000 }, { date: '2025-05-01', totalCents: 2_703_900 }],
        estimates: [
          {
            id: 'e1',
            vehicleId: 'v1',
            date: '2026-12-01',
            valueCents: 2_200_000,
            source: 'mobile.de',
            notes: null,
            investedCents: 2_703_900,
            createdAt: '2026-12-01T10:00:00Z',
          },
        ],
      },
    });
    renderAt('/vehicles/v1?tab=build');
    expect(await screen.findByText('vom 01.12.2026')).toBeTruthy();
    expect(screen.getAllByText(/−5\.039\s€/)).toHaveLength(2);
    expect(screen.getByText(/Kaufpreis 25\.000,00\s€ am 01\.03\.2024/)).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Schätzwert eintragen' }));
    });
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2026-12-16' } });
    fireEvent.change(screen.getByLabelText('Schätzwert', { selector: 'input' }), { target: { value: '21.500' } });
    fireEvent.change(screen.getByLabelText('Quelle', { selector: 'input' }), { target: { value: 'DAT' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    });
    expect(calls.find((c) => c.method === 'POST' && c.url === '/api/vehicles/v1/value-estimates')?.body).toEqual({
      date: '2026-12-16',
      valueCents: 2_150_000,
      source: 'DAT',
      notes: null,
    });
  });

  it('saves the purchase price on the vehicle', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/vehicles/v1?tab=build');
    await screen.findByText('Kein Kaufpreis hinterlegt.');
    await choose('Weitere Aktionen zur Wertentwicklung', 'Kaufpreis bearbeiten');
    fireEvent.change(screen.getByLabelText('Kaufpreis', { selector: 'input' }), { target: { value: '18.900' } });
    fireEvent.change(screen.getByLabelText('Kaufdatum'), { target: { value: '2023-05-20' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    });
    expect(calls.find((c) => c.method === 'PATCH' && c.url === '/api/vehicles/v1')?.body).toEqual({
      purchasePriceCents: 1_890_000,
      purchaseDate: '2023-05-20',
    });
  });
});

describe('Export and backup', () => {
  it('prints a dossier with installed parts, service history and the latest estimate', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    installMockApi([makeVehicle({ licensePlate: 'B-GT 123', purchasePriceCents: 2_500_000, purchaseDate: '2024-03-01' })], {
      parts: [
        makePart({ id: 'pa1', vehicleId: 'v1', name: 'Downpipe', status: 'installed', priceCents: 89_900, installedAt: '2025-05-01' }),
        makePart({ id: 'pa2', vehicleId: 'v1', name: 'Schalensitze', status: 'planned', priceCents: 150_000 }),
      ],
      service: [
        {
          id: 's1',
          vehicleId: 'v1',
          type: 'oil',
          title: 'Ölwechsel 5W-30',
          date: '2025-02-01',
          mileageKm: 61_000,
          costCents: 14_900,
          workshop: 'Autohaus',
          notes: null,
          fileId: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
      versions: [makeVersion({ id: 'ver1', vehicleId: 'v1', number: 1, label: 'Serie' })],
      value: {
        purchasePriceCents: 2_500_000,
        purchaseDate: '2024-03-01',
        invested: { purchaseCents: 2_500_000, partsCents: 89_900, serviceCents: 14_900, totalCents: 2_604_800 },
        investedByDay: [],
        estimates: [
          { id: 'e1', vehicleId: 'v1', date: '2026-12-01', valueCents: 2_200_000, source: 'DAT', notes: null, investedCents: 0, createdAt: '' },
        ],
      },
    });
    renderAt('/vehicles/v1/dossier');
    expect(await screen.findByRole('heading', { name: /Golf/ })).toBeTruthy();
    expect(within(screen.getByRole('article')).getByText('Fahrzeugakte')).toBeTruthy();
    expect(screen.getByText('Downpipe')).toBeTruthy();
    expect(screen.queryByText('Schalensitze')).toBeNull();
    expect(screen.getByText('Ölwechsel 5W-30')).toBeTruthy();
    expect(screen.getByText(/22\.000,00\s€ \(01\.12\.2026, DAT\)/)).toBeTruthy();
    expect(screen.getByText(/−4\.048\s€/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Drucken oder als PDF sichern' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('links the backup download from the garage', async () => {
    installMockApi([makeVehicle()]);
    renderAt('/');
    const link = await screen.findByRole('link', { name: 'Backup herunterladen' });
    expect(link.getAttribute('href')).toBe('/api/backup');
  });
});

describe('Automatic backups', () => {
  /** Three o'clock on a day in the past. */
  const nightOf = (daysAgo: number) => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setHours(3, 0, 0, 0);
    return date.toISOString();
  };
  const fine = { newestAt: nightOf(0), count: 7, failure: null };
  const textOf = (element: Element) => element.textContent?.replace(/\u00a0/g, ' ');

  it.each([
    [fine, 'Gesichert heute um 03:00', '7 Sicherungen vorhanden'],
    [{ ...fine, newestAt: nightOf(1), count: 1 }, 'Gesichert gestern um 03:00', '1 Sicherung vorhanden'],
    [{ ...fine, newestAt: '2026-01-15T12:00:00.000Z' }, 'Gesichert am 15.01.2026', '7 Sicherungen vorhanden'],
    [{ ...fine, newestAt: null, count: 0 }, 'Noch keine Sicherung', null],
    [null, 'Tägliche Sicherung ist ausgeschaltet', null],
  ])('are summed up in the sidebar: %#', async (daily, state, count) => {
    installMockApi([makeVehicle()], { backup: { daily, copy: null } });
    renderAt('/');
    const sidebar = await screen.findByRole('navigation', { name: 'Hauptnavigation' });
    expect(await within(sidebar).findByText(state)).toBeTruthy();
    expect(within(sidebar).queryAllByText(/vorhanden$/).map(textOf)).toEqual(count ? [count] : []);
    expect(screen.queryByText(/fehlgeschlagen/)).toBeNull();
  });

  it('are an alert in the garage and the sidebar when they fail', async () => {
    const failure = { since: '2026-01-16T02:00:00.000Z', problem: 'diskFull' as const };
    installMockApi([], { backup: { daily: { newestAt: '2026-01-15T12:00:00.000Z', count: 7, failure }, copy: null } });
    renderAt('/');
    await waitFor(() => expect(screen.getAllByText('Sicherung fehlgeschlagen')).toHaveLength(2));
    expect(screen.getAllByText('Auf dem Datenträger ist zu wenig Platz. Letzte Sicherung am 15.01.2026.')).toHaveLength(2);
  });

  it('are listed in the settings together with the second folder', async () => {
    const copy = { newestAt: nightOf(3), count: 4, sameDisk: false, failure: { since: nightOf(2), problem: 'unreachable' as const } };
    installMockApi([], { backup: { daily: fine, copy } });
    renderAt('/settings');
    const section = await screen.findByRole('region', { name: 'Sicherung' });
    const [daily, second] = within(section).getAllByRole('listitem');
    expect(textOf(daily!)).toBe('Tägliche SicherungZuletzt heute um 03:00 · 7 Sicherungen vorhandenAktuell');
    expect(second!.textContent).toMatch(/^Kopie im zweiten OrdnerDer Ordner ist nicht erreichbar\. Letzte Kopie am \d{2}\.\d{2}\.\d{4}\.Fehlgeschlagen$/);
  });

  it('warn about a second folder on the same disk and tell how to get one', async () => {
    installMockApi([], { backup: { daily: fine, copy: { ...fine, sameDisk: true } } });
    renderAt('/settings');
    expect(await screen.findByText('Liegt auf derselben Platte wie die Sicherungen. Ist das Netzlaufwerk eingebunden?')).toBeTruthy();
    cleanup();
    installMockApi([], { backup: { daily: fine, copy: null } });
    renderAt('/settings');
    expect(await screen.findByText(/BACKUP_COPY_DIR/)).toBeTruthy();
  });
});

describe('Integrations', () => {
  it('shows a new key once and why a webhook failed', async () => {
    installMockApi([], {
      webhooks: [
        {
          id: 'w1', name: 'Node-RED', url: 'http://nodered.lan:1880/virage', events: ['change', 'due'],
          createdAt: '2026-12-01T10:00:00.000Z', lastSentAt: '2026-12-02T10:00:00.000Z', lastError: 'answered with status 404',
        },
      ],
    });
    renderAt('/integrations');
    expect(await screen.findByText('Änderungen und Fälligkeiten · nodered.lan:1880 · zuletzt am 02.12.2026')).toBeTruthy();
    expect(screen.getByText('Fehlgeschlagen')).toBeTruthy();
    expect(screen.getByText('answered with status 404')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel anlegen' }));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Anlegen' }));
    });
    expect(((await screen.findByLabelText('Schlüssel')) as HTMLInputElement).value).toBe('virage_secret');
    expect(await screen.findByText('Angelegt am 01.12.2026 · noch nicht benutzt')).toBeTruthy();
  });
});

describe('Shopping list and stock', () => {
  const oil = {
    id: 'st1', vehicleId: null, name: 'Motoröl 5W-30', brand: 'Castrol', partNumber: null, unit: 'litre' as const, amountMilli: 6500, minAmountMilli: 5000,
    priceCents: 1190, place: 'Regal 2', notes: null, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
  };

  it('marks parts as ordered and puts what runs low on the shopping list', async () => {
    const part = { ...makePart({ id: 'p1', name: 'Downpipe', status: 'planned', priceCents: 69_900 }), projectTitle: 'Stage 1', vehicleLabel: 'Golf VII' };
    const { calls } = installMockApi([makeVehicle()], { shoppingList: [part, { ...part, id: 'p2', name: 'Dichtung', priceCents: null }], stock: [oil] });
    renderAt('/parts');
    expect(await screen.findByText('2 Teile · 699,00 € · 1 ohne Preis')).toBeTruthy();
    expect(screen.queryByText('Knapp')).toBeNull();
    await choose('Aktionen für Downpipe', 'Als „Bestellt“ markieren');
    expect(calls.find((c) => c.method === 'PATCH')).toEqual({ method: 'PATCH', url: '/api/parts/p1', body: { status: 'ordered' } });

    await choose('Aktionen für Motoröl 5W-30', 'Entnehmen');
    const field = await screen.findByLabelText('Menge (l)');
    fireEvent.change(field, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entnehmen' }));
    expect(screen.getByText('Im Lager sind nur 6,5 l.')).toBeTruthy();
    fireEvent.change(field, { target: { value: '4,5' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Entnehmen' }));
    });
    expect(await screen.findByText('Knapp')).toBeTruthy();
    expect(screen.getByText('noch 2 l, mindestens 5 l')).toBeTruthy();
  });
});

describe('Fuel log', () => {
  it('shows consumption stats and records a fill', async () => {
    const { calls } = installMockApi([makeVehicle()], {
      fuel: {
        entries: [
          {
            id: 'f2',
            vehicleId: 'v1',
            date: '2026-11-20',
            mileageKm: 10_800,
            volumeMl: 52_000,
            totalCents: 9_100,
            fullTank: true,
            station: 'Aral',
            notes: null,
            createdAt: '2026-11-20T10:00:00Z',
            updatedAt: '2026-11-20T10:00:00Z',
          },
        ],
        stats: {
          entryCount: 2,
          totalVolumeMl: 92_000,
          totalCents: 16_100,
          distanceKm: 800,
          avgLitresPer100Km: 6.5,
          centsPerKm: 11.38,
          avgCentsPerLitre: 175,
          intervals: [{ entryId: 'f2', distanceKm: 800, volumeMl: 52_000, totalCents: 9_100, litresPer100Km: 6.5 }],
        },
      },
    });
    renderAt('/vehicles/v1?tab=fuel');
    expect(await screen.findByText('6,5 l/100 km')).toBeTruthy();
    expect(screen.getByText('0,11 €/km')).toBeTruthy();
    expect(screen.getByText(/6,5 l\/100 km auf 800 km/)).toBeTruthy();

    const open = screen.getByRole('button', { name: 'Tankfüllung eintragen' });
    await act(async () => {
      fireEvent.click(open);
    });
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '11.400' } });
    fireEvent.change(screen.getByLabelText('Menge', { selector: 'input' }), { target: { value: '41,5' } });
    fireEvent.change(screen.getByLabelText('Betrag', { selector: 'input' }), { target: { value: '72,20' } });
    fireEvent.click(screen.getByLabelText('Vollgetankt'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    });
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.url).toBe('/api/vehicles/v1/fuel');
    expect(post?.body).toEqual({
      id: expect.any(String),
      date: '2026-12-10',
      mileageKm: 11_400,
      volumeMl: 41_500,
      totalCents: 7_220,
      fullTank: false,
      station: null,
      notes: null,
    });
  });
});

describe('Measuring logs', () => {
  it('lists logs on the vehicle page with their version', async () => {
    installMockApi([makeVehicle()], { logs: [makeLog({ versionId: 'ver1' })], versions: [makeVersion()] });
    renderAt('/vehicles/v1?tab=logs');
    const link = await screen.findByRole('link', { name: /Vollgas 3\. Gang/ });
    expect(link.getAttribute('href')).toBe('/logs/l1');
    expect(await screen.findByText(/1,5 s · 2 Messwerte · V1 · Serie/)).toBeTruthy();
  });

  it('charts the selected channels and overlays a comparison log', async () => {
    installMockApi([makeVehicle()], {
      versions: [makeVersion(), makeVersion({ id: 'ver2', number: 2, label: 'Stage 1' })],
      logs: [
        makeLog({ versionId: 'ver2' }),
        makeLog({
          id: 'l2',
          title: 'Serie Vollgas',
          versionId: 'ver1',
          channels: [{ id: 'c0', name: 'Boost pressure actual', unit: 'hPa', group: null, min: 1000, max: 1800, avg: 1400, count: 2 }],
          series: { c0: [[0, 1], [1000, 1800]] },
        }),
      ],
    });
    renderAt('/logs/l1');
    expect(await screen.findByRole('slider', { name: /Motordrehzahl/ })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /Ladedruck Ist/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Motordrehzahl' }));
    expect(screen.queryByRole('slider', { name: /Motordrehzahl/ })).toBeNull();

    fireEvent.change(await screen.findByLabelText('Vergleichen mit'), { target: { value: 'l2' } });
    expect(await screen.findByText('V1 · Serie')).toBeTruthy();
    expect(await screen.findByRole('columnheader', { name: 'Max Vergleich' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: '1.800' })).toBeTruthy();
  });
});

describe('Live data', () => {
  it('reads the fault memory with plain text, saves it and clears it after confirmation', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/live');
    fireEvent.click(await screen.findByRole('button', { name: 'Simulator starten' }));
    const read = await screen.findByRole('button', { name: 'Fehler auslesen' }, { timeout: 3000 });
    await act(async () => {
      fireEvent.click(read);
    });
    expect(await screen.findByText('Gemisch zu mager (Bank 1)', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText('Fehlzündung Zylinder 1')).toBeTruthy();
    expect(screen.getByText('Sporadisch')).toBeTruthy();
    expect(screen.getByText(/Motorkontrollleuchte an · 3 Fehler/)).toBeTruthy();
    await vi.waitFor(() => expect(calls.some((c) => c.url === '/api/vehicles/v1/fault-scans')).toBe(true));
    expect(calls.find((c) => c.url === '/api/vehicles/v1/fault-scans')?.body).toMatchObject({
      action: 'read',
      milOn: true,
      stored: ['P0171', 'P0301'],
      pending: ['P0420'],
      freezeFrame: { code: 'P0171' },
      source: 'Virage Live · ELM327 v1.5 (Simulator)',
    });

    expect(screen.getByText('6 von 7 abgeschlossen. Offen: Tankentlüftung.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Werte beim Auftreten von P0171' })).toBeTruthy();
    const tests = within(screen.getByRole('list', { name: 'Abgastests' })).getAllByRole('listitem');
    expect(tests[0]!.textContent).toMatch(/Fehlzündungen Zylinder 1.*höchstens 250.*Nicht bestanden.*320/);

    fireEvent.click(screen.getByRole('button', { name: 'Fehler löschen' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }));
    });
    expect(await screen.findByText('Keine Fehler gespeichert.', {}, { timeout: 3000 })).toBeTruthy();
    const posts = calls.filter((c) => c.url === '/api/vehicles/v1/fault-scans');
    expect(posts.at(-1)?.body).toMatchObject({ action: 'clear', stored: [], pending: [] });
  });

  it('shows a dashboard with an own value and a warning, also over the full screen', async () => {
    const stamps = { createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
    installMockApi([makeVehicle()], {
      customPids: [{ id: 'own-value', name: 'Öl (UDS)', unit: '°C', request: '22F45C', header: '7E0', formula: 'A-40', min: 0, max: 150, ...stamps }],
      dashboards: [
        {
          id: 'd1', name: 'Rennstrecke', ...stamps,
          gauges: [{ pid: 'own-value', style: 'dial', warnFrom: 90 }, { pid: '05', style: 'number', warnFrom: 110 }, { pid: '2F', style: 'bar', warnFrom: null }],
        },
      ],
    });
    renderAt('/live');
    expect(await screen.findByText('Öl (UDS) · Kühlmitteltemperatur')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simulator starten' }));
    fireEvent.change(await screen.findByLabelText('Dashboard', {}, { timeout: 3000 }), { target: { value: 'd1' } });
    const oil = await screen.findByRole('group', { name: 'Öl (UDS)' });
    await vi.waitFor(() => expect(oil.textContent).toBe('Öl (UDS)98 °CWarnung: ab 90 °C'), { timeout: 3000 });
    await vi.waitFor(() => expect(screen.getByRole('group', { name: 'Kühlmitteltemperatur' }).textContent).toBe('Kühlmitteltemperatur90 °CWarnung ab 110 °C'), { timeout: 3000 });
    expect(screen.getByText('Einige Werte dieses Dashboards kennt das Steuergerät nicht.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Vollbild' }));
    const hud = within(await screen.findByRole('dialog', { name: 'Vollbildanzeige' }));
    expect(hud.getAllByRole('group')).toHaveLength(2);
    fireEvent.click(hud.getByRole('button', { name: 'Spiegeln' }));
    expect(hud.getByRole('button', { name: 'Spiegeln' }).getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      fireEvent.click(hud.getByRole('button', { name: 'Schließen' }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('checks a dashboard before it is saved', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/live');
    fireEvent.click(await screen.findByRole('button', { name: 'Dashboard anlegen' }));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Alltag' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anzeige hinzufügen' }));
    const values = screen.getAllByLabelText('Messwert') as HTMLSelectElement[];
    fireEvent.change(values[2]!, { target: { value: '0C' } });
    fireEvent.change(screen.getAllByLabelText('Warnung ab')[0]!, { target: { value: '6.500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anlegen' }));
    expect(screen.getByText('Dieser Messwert ist schon dabei.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Anzeige 3 entfernen' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anlegen' }));
    });
    expect(calls.find((c) => c.method === 'POST' && c.url === '/api/dashboards')?.body).toEqual({
      name: 'Alltag',
      gauges: [{ pid: '0C', style: 'dial', warnFrom: 6500 }, { pid: '05', style: 'number', warnFrom: null }],
    });
  });

  it('runs the simulator, shows live values and saves a recording to the vehicle', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderAt('/live');
    expect((await screen.findByRole('button', { name: 'Adapter verbinden' })).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/nicht auf dem iPhone/)).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Simulator starten' }));
    });
    const rpm = await screen.findByRole('group', { name: 'Drehzahl' }, { timeout: 3000 });
    await vi.waitFor(() => expect(rpm.textContent).toMatch(/\d{3}/), { timeout: 3000 });
    expect(screen.getByRole('button', { name: 'Öltemperatur' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(await screen.findByRole('button', { name: 'Aufnahme starten' }));
    await vi.waitFor(() => expect(screen.getByText(/Aufnahme läuft · .* · [1-9]\d* Werte/)).toBeTruthy(), { timeout: 3000 });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Stoppen und speichern' }));
    });
    const post = calls.find((c) => c.url === '/api/vehicles/v1/logs/recorded');
    expect(post?.body).toMatchObject({ versionId: null, source: 'Virage Live · ELM327 v1.5 (Simulator)' });
    const body = post?.body as { channels: { name: string }[]; series: [number[], number[]][] };
    expect(body.channels.map((c) => c.name)).toContain('Drehzahl');
    expect(body.series[0]![0].length).toBe(body.series[0]![1].length);

    // Saving opens the new log; leaving the page stops the simulator.
    expect(await screen.findByRole('heading', { level: 1, name: /^Live / })).toBeTruthy();
  });
});

describe('Login', () => {
  const locked = { required: true, authenticated: false } as const;

  /** Lets the mock answer 401 like a server without a session until a login call succeeds. */
  function installLockedApi(hasPasskeys: boolean) {
    const mock = installMockApi([makeVehicle()], { auth: { ...locked, hasPasskeys } });
    const answer = fetch;
    let loggedIn = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const reply = (status: number) => new Response(status === 204 ? null : '{}', { status });
        if (url === '/api/auth/code') {
          loggedIn = (JSON.parse(String(init?.body)) as { code: string }).code === 'GOOD-CODE';
          return reply(loggedIn ? 204 : 401);
        }
        if (!loggedIn && !['/api/auth', '/api/health'].includes(url)) return reply(401);
        return answer(url, init);
      }),
    );
    return mock;
  }

  it('asks for a login code while there is no passkey and continues to the passkey setup', async () => {
    installLockedApi(false);
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Bei Virage anmelden' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mit Passkey anmelden' })).toBeNull();

    const submit = async (code: string) => {
      fireEvent.change(screen.getByLabelText('Anmeldecode'), { target: { value: code } });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Mit Code anmelden' }));
      });
    };
    await submit('BAD');
    expect(screen.getByRole('alert').textContent).toContain('falsch, abgelaufen oder schon benutzt');
    await submit('GOOD-CODE');
    expect(await screen.findByRole('heading', { level: 1, name: 'Zugang' })).toBeTruthy();
    expect(await screen.findByText(/Noch kein Passkey eingerichtet/)).toBeTruthy();
  });

  it('lists passkeys and offers no way to remove the one in use', async () => {
    installMockApi([], {
      auth: { required: true, authenticated: true, hasPasskeys: true },
      passkeys: [
        { id: 'a', name: 'iPhone', createdAt: '2026-12-01T10:00:00Z', lastUsedAt: null, current: false },
        { id: 'b', name: 'Mac', createdAt: '2026-12-02T10:00:00Z', lastUsedAt: '2026-12-20T10:00:00Z', current: true },
      ],
    });
    renderAt('/access');
    expect(await screen.findByRole('button', { name: 'Aktionen für den Passkey iPhone' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aktionen für den Passkey Mac' })).toBeNull();
    expect(await screen.findByRole('link', { name: 'Zugang' })).toBeTruthy();
  });

  it('hides the access page from the navigation while the login is off', async () => {
    installMockApi();
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Noch keine Fahrzeuge' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Zugang' })).toBeNull();
  });
});
