import { cleanup, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { preloadPages, routes } from '../app/routes';
import type { RunningCosts, ServiceEntry } from '../lib/types';
import { EMPTY_COSTS, installMockApi, makeMonths, makeVehicle, type MockData } from '../test/mockApi';

// Compiling a page takes longer than the queries below wait on a busy machine.
beforeAll(preloadPages, 30_000);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const running: RunningCosts = { from: '2025-01-01', to: '2026-12-26', distanceKm: 20_000, serviceCentsPerKm: 4, fixedCentsPerKm: 11.2, fuelCentsPerKm: 14.1 };
const golf = { serviceCents: 48_900, partsCents: 150_000, fixedCents: 61_200, fuelCents: 61_900, totalCents: 322_000 };
const caddy = { serviceCents: 0, partsCents: 0, fixedCents: 30_000, fuelCents: 0, totalCents: 30_000 };
const both = { serviceCents: 48_900, partsCents: 150_000, fixedCents: 91_200, fuelCents: 61_900, totalCents: 352_000 };

const costs: typeof EMPTY_COSTS = {
  ...EMPTY_COSTS,
  totalServiceCents: 98_900, totalPartsCents: 150_000, totalFixedCents: 91_200, totalFuelCents: 61_900, totalCents: 402_000,
  byMonth: makeMonths('2026-12', { '2026-03': both }),
  lastTwelveMonths: both,
  byYear: [{ year: 2026, ...both }],
  byServiceType: [{ type: 'brakes', cents: 60_000 }, { type: 'oil', cents: 38_900 }],
  byVehicle: [
    { vehicleId: 'v1', vehicleLabel: 'Volkswagen Golf VII GTI Performance', vehiclePlate: 'XX-VG 123', ...golf, running },
    { vehicleId: 'v2', vehicleLabel: 'Volkswagen Caddy', vehiclePlate: null, ...caddy, running: { ...running, fuelCentsPerKm: null } },
  ],
};

const service: ServiceEntry[] = [
  {
    id: 's1', vehicleId: 'v1', vehicleLabel: 'Volkswagen Golf VII GTI Performance', vehiclePlate: 'XX-VG 123', type: 'brakes', title: 'Bremsbeläge', date: '2026-03-11',
    mileageKm: 90_000, costCents: 48_900, workshop: 'ATU', notes: null, fileId: null, createdAt: '2026-03-11T10:00:00.000Z', updatedAt: '2026-03-11T10:00:00.000Z',
  },
];

function renderPage(path = '/costs', data: MockData = { costs, service }, vehicles = [makeVehicle(), makeVehicle({ id: 'v2', model: 'Caddy', variant: null, licensePlate: null })]) {
  installMockApi(vehicles, data);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  return router;
}

const plain = (element: HTMLElement) => element.textContent!.replaceAll('\u00a0', ' ');

describe('CostsPage', () => {
  it('begins with the costs of all vehicles', async () => {
    renderPage();
    const sum = await screen.findByText('3.520 €');
    expect(plain(sum.parentElement!)).toBe('3.520 € in zwölf Monaten, davon 619 € Kraftstoff.');
    expect(screen.getByRole('region', { name: 'Alle Fahrzeuge' }).contains(sum)).toBe(true);
  });

  it('compares the vehicles in the same twelve months and by kilometre', async () => {
    renderPage();
    const table = within(await screen.findByRole('region', { name: 'Je Fahrzeug in zwölf Monaten' })).getByRole('table');
    const [head, ...rows] = within(table).getAllByRole('row');
    expect(within(head!).getAllByRole('columnheader').map(plain)).toEqual(['Fahrzeug', 'Fixkosten', 'Kraftstoff', 'Wartung', 'Umbau', 'Summe', 'je km']);
    expect(rows.map((row) => within(row).getAllByRole('cell').map(plain))).toEqual([
      ['612 €', '619 €', '489 €', '1.500 €', '3.220 €', '29 ct'],
      ['300 €', '0 €', '0 €', '0 €', '300 €', '–'],
    ]);
    expect(within(rows[0]!).getByRole('link', { name: /Golf VII GTI Performance/ }).getAttribute('href')).toBe('/vehicles/v1');
    expect(within(rows[1]!).getByRole('link', { name: 'Volkswagen Caddy' }).getAttribute('href')).toBe('/vehicles/v2');
    expect(screen.getByText('Je km: laufende Kosten seit dem ersten Tanken, ohne Umbau und Kaufpreis.')).toBeTruthy();
  });

  it('tells what everything has cost so far and what was the most expensive', async () => {
    renderPage();
    const totals = await screen.findByRole('region', { name: 'Insgesamt' });
    expect([...totals.querySelectorAll('.metric')].map((metric) => plain(metric as HTMLElement))).toEqual([
      'Gesamt4.020,00 €', 'Umbau1.500,00 €', 'Wartung989,00 €', 'Kraftstoff619,00 €', 'Fixkosten912,00 €',
    ]);
    expect(plain(within(totals).getByText(/^Am teuersten/))).toBe('Am teuersten: Bremsen 600,00 €, Ölwechsel 389,00 €');
  });

  it('lists the last services of all vehicles and takes new ones', async () => {
    renderPage();
    const last = within(await screen.findByRole('region', { name: 'Letzte Wartungen' }));
    const vehicle = await last.findByRole('link', { name: 'Kennzeichen XX-VG 123, Volkswagen Golf VII GTI Performance' });
    expect(vehicle.getAttribute('href')).toBe('/vehicles/v1');
    expect(last.getByText('Bremsbeläge')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wartung eintragen' })).toBeTruthy();
  });

  it('is still found where maintenance and costs used to be', async () => {
    const router = renderPage('/service');
    expect(await screen.findByRole('heading', { level: 1, name: 'Kosten' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/costs');
  });

  it('starts with a vehicle', async () => {
    renderPage('/costs', {}, []);
    expect(await screen.findByRole('heading', { name: 'Noch keine Fahrzeuge' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Alle Fahrzeuge' })).toBeNull();
  });

  it('has no empty tables before the first cost', async () => {
    renderPage('/costs', {});
    expect(await screen.findByText(/^Noch keine Kosten erfasst\./)).toBeTruthy();
    expect(screen.queryByRole('region', { name: /^Je Fahrzeug/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Insgesamt' })).toBeNull();
    expect(screen.getByText('Noch keine Wartungen eingetragen.')).toBeTruthy();
  });
});
