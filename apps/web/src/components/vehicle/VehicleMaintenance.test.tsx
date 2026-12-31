import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { ServiceEntry, StoredFile } from '../../lib/types';
import { EMPTY_TIMELINE, installMockApi, makeReminder, makeVehicle, type MockData } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { VehicleServiceBook, VehicleUpcoming } from './VehicleMaintenance';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (patch: Partial<ServiceEntry>): ServiceEntry => ({
  id: 's1', vehicleId: 'v1', type: 'inspection', title: 'Inspektion', date: '2026-03-02', mileageKm: 90_000, costCents: 42_000,
  workshop: 'Autohaus Nord', notes: null, fileId: null, createdAt: '2026-03-02T10:00:00.000Z', updatedAt: '2026-03-02T10:00:00.000Z', ...patch,
});

const insurance: StoredFile = {
  id: 'd1', vehicleId: 'v1', kind: 'document', category: 'insurance', originalName: 'Police 2027.pdf', mimeType: 'application/pdf', sizeBytes: 1000,
  expiresOn: '2027-01-04', createdAt: '2026-01-01T10:00:00.000Z', url: '/api/files/d1',
  due: { nextDate: '2027-01-04', nextKm: null, daysLeft: 9, kmLeft: null, status: 'soon' },
};

function renderTab({ phone = false, files = [], ...data }: MockData & { phone?: boolean } = {}) {
  if (phone) pretendPhone();
  const vehicle = makeVehicle();
  const { calls } = installMockApi([vehicle], data);
  const tab = (
    <>
      <VehicleUpcoming vehicle={vehicle} documents={files} />
      <VehicleServiceBook vehicleId="v1" documents={files} />
    </>
  );
  render(<App router={createMemoryRouter([{ path: '/', element: tab }])} />);
  return { calls };
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const plain = (element: HTMLElement) => element.textContent!.replaceAll('\u00a0', ' ');

describe('VehicleUpcoming', () => {
  const byMileage = makeReminder({ due: { nextDate: null, nextKm: 105_000, daysLeft: null, kmLeft: 6_580, status: 'ok' }, expectedDate: '2027-10-12' });
  const byDate = makeReminder({ id: 'r2', type: 'hu', title: 'HU / AU', due: { nextDate: '2027-05-01', nextKm: null, daysLeft: 121, kmLeft: null, status: 'ok' } });

  it('lists reminders and documents by the day on which they come up', async () => {
    renderTab({ reminders: [byMileage, byDate], files: [insurance] });
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((row) => plain(row).slice(0, 18))).toEqual([expect.stringMatching(/^Versicherung endet/), expect.stringMatching(/^HU \/ AU/), expect.stringMatching(/^Ölwechsel/)]);
    expect(plain(rows[2]!)).toContain('bei 105.000 km, etwa Oktober 2027');
  });

  it('says what the forecast is based on, but only next to one', async () => {
    const timeline = { ...EMPTY_TIMELINE, kmPerMonth: 684 };
    renderTab({ reminders: [byMileage], timeline });
    expect(await screen.findByText('Prognose mit 680 km im Monat, gerechnet aus den Kilometerständen der letzten zwölf Monate.')).toBeTruthy();
    cleanup();
    renderTab({ reminders: [byDate], timeline });
    await screen.findByText('HU / AU');
    expect(screen.queryByText(/^Prognose/)).toBeNull();
  });

  it('names the last time next to the entry, and on phones below it, where the title needs the width', async () => {
    const reminders = [makeReminder({ lastDoneDate: '2026-01-05', lastDoneKm: 64_200 })];
    const place = async () => (await screen.findByText('zuletzt 05.01.2026 bei 64.200 km')).closest('.list__main, .list__trailing')!.className;
    renderTab({ reminders });
    expect(await place()).toBe('list__trailing');
    cleanup();
    renderTab({ reminders, phone: true });
    expect(await place()).toBe('list__main');
  });

  it('deletes a reminder after asking', async () => {
    const { calls } = renderTab({ reminders: [byDate] });
    await press(await screen.findByRole('button', { name: 'Aktionen für HU / AU' }));
    await press(screen.getByRole('menuitem', { name: 'Löschen' }));
    await press(screen.getByRole('button', { name: 'Löschen' }));
    expect(calls.find(({ method }) => method === 'DELETE')?.url).toBe('/api/reminders/r2');
  });

  it('says what reminders are good for as long as there are none', async () => {
    renderTab();
    expect(await screen.findByText('Noch keine Erinnerungen, z. B. für HU, Ölwechsel oder DSG-Öl.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Erinnerung anlegen' })).toBeTruthy();
  });
});

describe('VehicleServiceBook', () => {
  const service = [
    entry({ id: 's3', type: 'tires', title: 'Vier Sommerreifen', date: '2026-04-11', mileageKm: null, costCents: 81_900, workshop: null, notes: 'Michelin', fileId: 'd1' }),
    entry({}),
    entry({ id: 's1', type: 'hu', title: 'HU/AU', date: '2025-04-10', mileageKm: null, costCents: null, workshop: 'TÜV' }),
    entry({ id: 's0', type: 'other', title: 'Rückruf', date: '2025-01-10', costCents: null }),
  ];

  it('is a table with all that was done and its sum, naming the kind only where the title does not', async () => {
    renderTab({ service });
    const table = within(await screen.findByRole('region', { name: 'Wartungen' }));
    expect(screen.getByRole('heading', { name: 'Verlauf' })).toBeTruthy();
    expect(plain(screen.getByText(/^4 Einträge/))).toBe('4 Einträge, zusammen 1.239,00 €.');
    const [head, ...rows] = table.getAllByRole('row');
    expect(within(head!).getAllByRole('columnheader').map(plain)).toEqual(['Arbeit', 'Datum', 'Kilometerstand', 'Werkstatt', 'Kosten', 'Aktionen']);
    expect(rows.map((row) => within(row).getAllByRole('cell').map(plain))).toEqual([
      ['Vier SommerreifenMichelin · Beleg', '11.04.2026', '–', '', '819,00 €', ''],
      ['Inspektion', '02.03.2026', '90.000 km', 'Autohaus Nord', '420,00 €', ''],
      ['HU/AU', '10.04.2025', '–', 'TÜV', '–', ''],
      ['RückrufSonstiges', '10.01.2025', '90.000 km', 'Autohaus Nord', '–', ''],
    ]);
    expect(table.getByRole('link', { name: 'Beleg' }).getAttribute('href')).toBe('/api/files/d1');
  });

  it('is a list on phones', async () => {
    renderTab({ service, phone: true });
    const row = (await screen.findByText('Inspektion')).closest('li')!;
    expect(plain(row)).toContain('02.03.2026 · 90.000 km · Autohaus Nord');
    expect(plain(row)).toContain('420,00 €');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('deletes an entry after asking', async () => {
    const { calls } = renderTab({ service });
    await press(await screen.findByRole('button', { name: 'Aktionen für Rückruf' }));
    await press(screen.getByRole('menuitem', { name: 'Löschen' }));
    await press(screen.getByRole('button', { name: 'Löschen' }));
    expect(calls.find(({ method }) => method === 'DELETE')?.url).toBe('/api/service/s0');
  });
});
