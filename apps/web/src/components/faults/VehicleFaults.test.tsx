import { cleanup, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { FaultScan } from '../../lib/types';
import { installMockApi, makeVehicle } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { VehicleFaults } from './VehicleFaults';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const scan = (patch: Partial<FaultScan>): FaultScan => ({
  id: 'fs1', vehicleId: 'v1', action: 'read', milOn: true, stored: ['P0299'], pending: [], readiness: null, freezeFrame: null, monitorTests: null, source: null,
  createdAt: '2026-12-16T12:00:00', ...patch,
});

function renderFaults(faultScans: FaultScan[], phone = false) {
  if (phone) pretendPhone();
  installMockApi([makeVehicle()], { faultScans });
  render(<App router={createMemoryRouter([{ path: '/', element: <VehicleFaults vehicleId="v1" /> }])} />);
}

const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

describe('VehicleFaults', () => {
  it('explains the codes of the last read-out', async () => {
    renderFaults([scan({ pending: ['P0301', 'P0299'] })]);
    const table = await screen.findByRole('table');
    expect(screen.getByText('Gelesen am 16.12.2026 12:00.')).toBeTruthy();
    const [, ...rows] = within(table).getAllByRole('row');
    expect(rows.map(cells)).toEqual([
      ['P0299', 'Ladedruck zu niedrig (Underboost)', 'Gespeichert'],
      ['P0301', expect.stringMatching(/Zylinder 1/), 'Sporadisch'],
    ]);
    expect(screen.queryByText(/^Verlauf/)).toBeNull();
  });

  it('says that the memory was cleared since, and keeps what was there before', async () => {
    renderFaults([
      scan({ id: 'fs3', action: 'clear', stored: [], createdAt: '2026-12-16T12:05:00' }),
      scan({ id: 'fs2' }),
      scan({ id: 'fs1', stored: ['P0171'], createdAt: '2026-05-02T09:30:00' }),
    ]);
    expect(await screen.findByText('Gelesen am 16.12.2026 12:00, danach gelöscht.')).toBeTruthy();
    const history = screen.getByText('Verlauf (2)').closest('details')!;
    expect(within(history).getByText('Fehlerspeicher gelöscht')).toBeTruthy();
    expect(within(history).getByText('02.05.2026 09:30')).toBeTruthy();
    expect(within(history).getByText('P0171')).toBeTruthy();
  });

  it('says so when nothing is stored, and shows the other results', async () => {
    const readiness = { monitors: [{ id: 'catalyst', complete: true }] } as FaultScan['readiness'];
    renderFaults([scan({ stored: [], milOn: false, readiness })]);
    expect(await screen.findByText('Keine Fehler gespeichert.')).toBeTruthy();
    expect(screen.getByText('Prüfungen und Messwerte')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('is a list on phones', async () => {
    renderFaults([scan({ pending: ['P0301'] })], true);
    const list = within(await screen.findByRole('list', { name: 'Fehlercodes' }));
    expect(list.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['P0299Ladedruck zu niedrig (Underboost)', expect.stringMatching(/^P0301.*Sporadisch$/)]);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('tells how to read the memory', async () => {
    renderFaults([]);
    expect(await screen.findByText('Noch nicht ausgelesen. Das geht unter Live-Daten mit verbundenem Adapter.')).toBeTruthy();
  });

  it('copes with a memory that was only cleared', async () => {
    renderFaults([scan({ action: 'clear', stored: [] })]);
    expect(await screen.findByText('Gelöscht am 16.12.2026 12:00.')).toBeTruthy();
  });
});
