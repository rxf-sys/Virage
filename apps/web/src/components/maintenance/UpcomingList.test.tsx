import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { ExpiringDocument, Reminder } from '../../lib/types';
import { upcomingOf } from '../../lib/upcoming';
import { installMockApi, makeReminder, makeVehicle } from '../../test/mockApi';
import { UpcomingList } from './UpcomingList';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const insurance: ExpiringDocument = {
  id: 'd1',
  vehicleId: 'v1',
  vehicleLabel: 'Volkswagen Golf VII GTI Performance',
  vehiclePlate: 'XX-VG 123',
  kind: 'document',
  category: 'insurance',
  originalName: 'Police 2027.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 1000,
  expiresOn: '2027-01-04',
  createdAt: '2026-01-01T10:00:00.000Z',
  url: '/api/files/d1',
  due: { nextDate: '2027-01-04', nextKm: null, daysLeft: 9, kmLeft: null, status: 'soon' },
};

async function renderList(reminders: Reminder[], documents: ExpiringDocument[] = [], showVehicle = false) {
  const { calls } = installMockApi([makeVehicle()], { reminders });
  const list = <UpcomingList items={upcomingOf(reminders, documents)} showVehicle={showVehicle} />;
  render(<App router={createMemoryRouter([{ path: '/', element: list }])} />);
  return { calls, rows: await screen.findAllByRole('listitem') };
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));

describe('UpcomingList', () => {
  it('says what is due, when, and when it was done last', async () => {
    const { rows } = await renderList([makeReminder({ due: { nextDate: '2026-11-01', nextKm: null, daysLeft: -45, kmLeft: null, status: 'overdue' } })]);
    expect(rows[0]!.textContent).toContain('Ölwechselseit 45 Tagen überfälligzuletzt 01.11.2025 bei 84.000\u00a0km');
    expect(within(rows[0]!).getByRole('button', { name: 'Erledigt: Ölwechsel' })).toBeTruthy();
  });

  it('names the vehicle in lists across all of them and leads to its page', async () => {
    const { rows } = await renderList([makeReminder()], [insurance], true);
    expect(within(rows[0]!).getByRole('img', { name: 'Kennzeichen XX-VG 123' })).toBeTruthy();
    expect(within(rows[0]!).getByRole('link', { name: 'Ölwechsel' }).getAttribute('href')).toBe('/vehicles/v1?tab=service');
    expect(within(rows[0]!).getByRole('button', { name: 'Erledigt: Ölwechsel, Volkswagen Golf VII GTI Performance' })).toBeTruthy();
    expect(within(rows[1]!).getByRole('link', { name: 'Versicherung endet' }).getAttribute('href')).toBe('/vehicles/v1?tab=data');
  });

  it('opens a document that runs out, and has nothing to do for what is done', async () => {
    const done = makeReminder({ id: 'r2', title: 'Rückruf', due: { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null, status: 'done' } });
    const { rows } = await renderList([done], [insurance]);
    expect(within(rows[0]!).getByRole('link', { name: 'Öffnen: Versicherung endet' }).getAttribute('href')).toBe('/api/files/d1');
    expect(within(rows[1]!).queryByRole('button')).toBeNull();
  });

  it('enters the service that completes a reminder', async () => {
    const { calls, rows } = await renderList([makeReminder({ id: 'r7', type: 'other', title: 'Unterbodenwäsche', intervalKm: null })]);
    await press(within(rows[0]!).getByRole('button', { name: /^Erledigt/ }));
    const form = await screen.findByRole('dialog', { name: 'Unterbodenwäsche erledigt' });
    expect((within(form).getByLabelText('Bezeichnung') as HTMLInputElement).value).toBe('Unterbodenwäsche');
    fireEvent.change(within(form).getByLabelText('Datum'), { target: { value: '2026-12-28' } });
    await press(within(form).getByRole('button', { name: 'Eintragen' }));
    const post = calls.find(({ method }) => method === 'POST');
    expect(post?.url).toBe('/api/vehicles/v1/service');
    expect(post?.body).toMatchObject({ type: 'other', title: 'Unterbodenwäsche', date: '2026-12-28', reminderId: 'r7' });
  });

  it('asks for the mileage if the next time depends on it', async () => {
    const { calls, rows } = await renderList([makeReminder()]);
    await press(within(rows[0]!).getByRole('button', { name: /^Erledigt/ }));
    await press(screen.getByRole('button', { name: 'Eintragen' }));
    expect(screen.getByText('Bitte den Kilometerstand eintragen. Davon hängt der nächste Termin ab.')).toBeTruthy();
    expect(calls.some(({ method }) => method === 'POST')).toBe(false);
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '98.500' } });
    await press(screen.getByRole('button', { name: 'Eintragen' }));
    expect(calls.find(({ method }) => method === 'POST')?.body).toMatchObject({ mileageKm: 98_500, reminderId: 'r1' });
  });
});
