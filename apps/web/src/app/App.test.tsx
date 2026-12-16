import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installMockApi, makeVehicle } from '../test/mockApi';
import { App } from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App shell', () => {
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

  it('shows a not-found page for unknown routes', async () => {
    installMockApi();
    renderAt('/does-not-exist');
    expect(await screen.findByRole('heading', { name: 'Diese Seite gibt es nicht' })).toBeTruthy();
  });
});

describe('Garage', () => {
  it('shows an empty state without vehicles', async () => {
    installMockApi();
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Noch keine Fahrzeuge' })).toBeTruthy();
  });

  it('lists vehicles with power in PS and mileage', async () => {
    installMockApi([makeVehicle()]);
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Volkswagen Golf VII GTI Performance' })).toBeTruthy();
    expect(screen.getByText('230 PS')).toBeTruthy();
    expect(screen.getByText('98.420')).toBeTruthy();
  });
});

describe('Vehicle form', () => {
  it('shows validation errors and does not submit', async () => {
    const { calls } = installMockApi();
    renderAt('/vehicles/new');
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Fahrzeug anlegen' }));
    });
    expect(screen.getByText('Bitte die Marke angeben.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('creates a vehicle and opens its page', async () => {
    const { calls } = installMockApi();
    renderAt('/vehicles/new');
    fireEvent.change(await screen.findByLabelText('Marke *'), { target: { value: 'Audi' } });
    fireEvent.change(screen.getByLabelText('Modell *'), { target: { value: 'A3' } });
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '121.050' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Fahrzeug anlegen' }));
    });
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toMatchObject({ make: 'Audi', model: 'A3', mileageKm: 121050, variant: null });
    expect(await screen.findByRole('heading', { level: 2, name: 'Stammdaten' })).toBeTruthy();
  });
});
