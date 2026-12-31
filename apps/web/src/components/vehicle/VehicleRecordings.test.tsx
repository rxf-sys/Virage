import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import { EMPTY_TIMELINE, installMockApi, makeEntry, makeLog, makeVehicle, type MockData } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { VehicleRecordings } from './VehicleRecordings';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderRecordings({ phone = false, ...data }: MockData & { phone?: boolean } = {}) {
  if (phone) pretendPhone();
  installMockApi([makeVehicle()], data);
  render(<App router={createMemoryRouter([{ path: '/', element: <VehicleRecordings vehicleId="v1" /> }])} />);
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const data: MockData = {
  logs: [makeLog()],
  codingScans: [{ id: 'c1', vehicleId: 'v1', versionId: null, scannedAt: '2026-12-15T10:00:00', mileageKm: 74_240, originalName: 'scan.txt', units: [], createdAt: '2026-12-15T10:00:00.000Z' }],
  timeline: {
    ...EMPTY_TIMELINE,
    entries: [
      makeEntry({ kind: 'measurement', path: '/logs/l1', mileageKm: 78_412, estimated: true }),
      makeEntry({ kind: 'measurement', path: '/vehicles/v1/codings/c1', mileageKm: 74_240 }),
    ],
  },
};

describe('VehicleRecordings', () => {
  it('is a table of logs and scans, each with the way to its page', async () => {
    renderRecordings(data);
    const table = within(await screen.findByRole('table'));
    expect(await table.findByText('etwa 78.400 km')).toBeTruthy();
    const rows = table.getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell').slice(1).map((cell) => cell.textContent))).toEqual([
      ['15.12.2026', '74.240\u00a0km'],
      ['14.12.2026', 'etwa 78.400\u00a0km'],
    ]);
    expect(table.getByRole('link', { name: 'Auto-Scan' }).getAttribute('href')).toBe('/vehicles/v1/codings/c1');
    expect(table.getByRole('link', { name: 'Vollgas 3. Gang' }).getAttribute('href')).toBe('/logs/l1');
  });

  it('is a list on phones', async () => {
    renderRecordings({ ...data, phone: true });
    const link = await screen.findByRole('link', { name: /^Vollgas 3\. Gang/ });
    expect(await within(link).findByText('14.12.2026, etwa 78.400 km')).toBeTruthy();
    expect(within(link).getByText(/^1,5 s/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('takes both kinds of files', async () => {
    renderRecordings();
    expect(await screen.findByText(/^Noch keine Messfahrten und Auto-Scans\./)).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Messfahrt hochladen' }));
    expect(screen.getByRole('dialog', { name: 'Messfahrt hochladen' })).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Schließen' }));
    await press(screen.getByRole('button', { name: 'Weitere Aktionen zu Messfahrten und Codierungen' }));
    await press(screen.getByRole('menuitem', { name: 'Auto-Scan hochladen' }));
    expect(screen.getByRole('dialog', { name: 'Auto-Scan hochladen' })).toBeTruthy();
  });
});
