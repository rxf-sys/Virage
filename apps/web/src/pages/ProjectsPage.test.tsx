import { cleanup, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { preloadPages, routes } from '../app/routes';
import { installMockApi, makeProject, makeVehicle } from '../test/mockApi';

beforeAll(preloadPages, 30_000);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ProjectsPage', () => {
  it('has a section for every vehicle with projects, in the order of the garage', async () => {
    installMockApi([makeVehicle(), makeVehicle({ id: 'v2', make: 'Audi', model: 'S3', variant: null }), makeVehicle({ id: 'v3', model: 'Caddy', variant: null })], {
      projects: [
        makeProject({ id: 'p3', vehicleId: 'v2', vehicleLabel: 'Audi S3', title: 'Auspuff', status: 'planned' }),
        makeProject({ id: 'p1', title: 'Fahrwerk', status: 'done', partCount: 2, spentCents: 89_900, totalCents: 89_900 }),
        makeProject({ id: 'p2', title: 'Stage 1' }),
      ],
    });
    render(<App router={createMemoryRouter(routes, { initialEntries: ['/projects'] })} />);
    const golf = within(await screen.findByRole('region', { name: 'Golf VII GTI Performance' }));
    expect(golf.getByRole('link', { name: 'Golf VII GTI Performance' }).getAttribute('href')).toBe('/vehicles/v1?tab=build');
    expect(golf.getAllByRole('listitem').map((row) => within(row).getByRole('link').getAttribute('href'))).toEqual(['/projects/p2', '/projects/p1']);
    expect(within(screen.getByRole('region', { name: 'S3' })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Caddy' })).toBeNull();
    expect(screen.getByText(/^3 Projekte · 899,00\s€ ausgegeben$/)).toBeTruthy();
  });
});
