import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { installMockApi, makeHotspot, makePart, makeVehicle } from '../../test/mockApi';
import type { VehicleSceneProps } from './VehicleScene';
import { Vehicle3D } from './Vehicle3D';

// WebGL is not available in jsdom; the stub exposes the scene's callbacks instead.
vi.mock('./VehicleScene', () => ({
  default: ({ placing, hotspots, selectedId, modelUrl, modelAttempt, onPlace, onModelError }: VehicleSceneProps) => (
    <div data-testid="scene" data-model={modelUrl ?? 'default'} data-attempt={modelAttempt} data-selected={selectedId ?? ''}>
      {hotspots.length} Markierungen
      <button type="button" onClick={() => onModelError(new Error('Failed to fetch'))}>
        Ladefehler auslösen
      </button>
      {placing && (
        <button type="button" onClick={() => onPlace([1.3, 0.45, -0.8])}>
          Modell anklicken
        </button>
      )}
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderSection(models = [] as Parameters<typeof Vehicle3D>[0]['models']) {
  return render(<App router={createMemoryRouter([{ path: '/', element: <Vehicle3D vehicleId="v1" models={models} /> }])} />);
}

describe('3D view', () => {
  it('places a hotspot on the model and links it to a part', async () => {
    const { calls } = installMockApi([makeVehicle()], { parts: [makePart()] });
    renderSection();
    expect(await screen.findByText(/Markiere verbaute Teile/)).toBeTruthy();
    expect(screen.getByTestId('scene').dataset.model).toBe('default');

    fireEvent.click(screen.getByRole('button', { name: 'Markierung setzen' }));
    expect(screen.getByRole('status').textContent).toContain('Klicke auf das Fahrzeug');
    fireEvent.click(screen.getByRole('button', { name: 'Modell anklicken' }));

    const partSelect = await screen.findByLabelText('Teil');
    await act(async () => {
      fireEvent.change(partSelect, { target: { value: 'part1' } });
    });
    expect((screen.getByLabelText('Bezeichnung') as HTMLInputElement).value).toBe('Gewindefahrwerk');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    });

    const post = calls.find((c) => c.method === 'POST' && c.url === '/api/vehicles/v1/hotspots');
    expect(post?.body).toEqual({ label: 'Gewindefahrwerk', partId: 'part1', note: null, x: 1.3, y: 0.45, z: -0.8 });
    const detail = await screen.findByLabelText('Markierung Gewindefahrwerk');
    expect(detail.querySelector('a')?.getAttribute('href')).toBe('/projects/p1');
    expect(detail.textContent).toContain('Verbaut');
    expect(screen.getByTestId('scene').dataset.selected).toBe('h1');
  });

  it('requires a label before saving', async () => {
    const { calls } = installMockApi([makeVehicle()]);
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Markierung setzen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Modell anklicken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText('Bitte eine Bezeichnung eingeben.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('offers a retry when the uploaded model could not be loaded', async () => {
    installMockApi([makeVehicle()]);
    renderSection([
      { id: 'm1', vehicleId: 'v1', kind: 'model', category: null, originalName: 'golf.glb', mimeType: 'model/gltf-binary', sizeBytes: 10, expiresOn: null, due: null, createdAt: '', url: '/api/files/m1' },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Ladefehler auslösen' }));
    expect(screen.getByRole('alert').textContent).toContain('konnte nicht geladen werden');
    expect(screen.getByTestId('scene').dataset.attempt).toBe('0');

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('scene').dataset.attempt).toBe('1');
  });

  it('selects, edits and deletes existing hotspots and uses an uploaded model', async () => {
    const { calls } = installMockApi([makeVehicle()], { hotspots: [makeHotspot(), makeHotspot({ id: 'h2', label: 'Auspuff' })] });
    renderSection([
      { id: 'm1', vehicleId: 'v1', kind: 'model', category: null, originalName: 'golf.glb', mimeType: 'model/gltf-binary', sizeBytes: 10, expiresOn: null, due: null, createdAt: '', url: '/api/files/m1' },
    ]);
    expect(screen.getByTestId('scene').dataset.model).toBe('/api/files/m1');
    expect(screen.getByRole('button', { name: 'Aktionen für das 3D-Modell' })).toBeTruthy();

    const list = await screen.findByRole('list', { name: 'Markierungen' });
    fireEvent.click(list.querySelectorAll('button')[1] as HTMLButtonElement);
    expect(screen.getByLabelText('Markierung Auspuff').textContent).toContain('Kein Teil verknüpft');

    fireEvent.click(screen.getByRole('button', { name: 'Aktionen für Auspuff' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bearbeiten' }));
    const note = screen.getByLabelText('Notiz');
    fireEvent.change(note, { target: { value: 'Klappe prüfen' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    });
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ label: 'Auspuff', partId: null, note: 'Klappe prüfen' });
    expect((await screen.findByText('Klappe prüfen')).className).toBe('hotspot-detail__note');

    fireEvent.click(screen.getByRole('button', { name: 'Aktionen für Auspuff' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Löschen' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    });
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/hotspots/h2')).toBe(true);
    expect(await screen.findByText('1 Markierungen')).toBeTruthy();
  });
});
