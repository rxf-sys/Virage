import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../lib/queryClient';
import { installMockApi } from '../../test/mockApi';
import { FuelEntryForm } from '../fuel/FuelEntryForm';
import { ServiceEntryForm } from '../maintenance/ServiceEntryForm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const photo = new File(['photo'], 'receipt.jpg', { type: 'image/jpeg' });
const RECEIPTS = {
  fuel: { date: '2026-03-14', volumeMl: 45_230, totalCents: 8137, station: 'Aral München', mileageKm: null },
  service: { type: 'brakes', title: 'Bremsbeläge vorne', date: '2026-03-10', mileageKm: 61_000, costCents: 21_900, workshop: 'ATU' },
} as const;

const show = (form: React.ReactElement) => render(<QueryClientProvider client={createQueryClient()}>{form}</QueryClientProvider>);
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;
const choosePhoto = async () => fireEvent.change(await screen.findByLabelText('Beleg fotografieren'), { target: { files: [photo] } });

describe('ReceiptPhoto', () => {
  it('fills in a fuel stop, keeps what is missing and saves only on request', async () => {
    installMockApi([], { receipts: RECEIPTS });
    const onSubmit = vi.fn(async () => undefined);
    show(<FuelEntryForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Kilometerstand'), { target: { value: '78450' } });
    await choosePhoto();
    expect(await screen.findByText(/Nicht gelesen: Kilometerstand\./)).toBeTruthy();
    expect([valueOf('Datum'), valueOf('Kilometerstand'), valueOf('Menge'), valueOf('Betrag'), valueOf('Tankstelle')]).toEqual(['2026-03-14', '78450', '45,23', '81,37', 'Aral München']);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
    expect(onSubmit).toHaveBeenCalledWith({ date: '2026-03-14', mileageKm: 78_450, volumeMl: 45_230, totalCents: 8137, fullTank: true, station: 'Aral München', notes: null });
  });

  it('fills in a service entry', async () => {
    installMockApi([], { receipts: RECEIPTS });
    show(<ServiceEntryForm onSubmit={async () => undefined} />);
    await choosePhoto();
    expect(await screen.findByText('Übernommen, bitte mit dem Beleg vergleichen.')).toBeTruthy();
    expect([valueOf('Art'), valueOf('Bezeichnung'), valueOf('Datum'), valueOf('Kilometerstand'), valueOf('Kosten'), valueOf('Werkstatt')]).toEqual(['brakes', 'Bremsbeläge vorne', '2026-03-10', '61000', '219,00', 'ATU']);
  });

  it('shows why a receipt could not be read', async () => {
    installMockApi([], { receipts: 'Der Server erreicht die Claude API nicht.' });
    show(<FuelEntryForm onSubmit={async () => undefined} />);
    await choosePhoto();
    expect((await screen.findByRole('alert')).textContent).toBe('Der Server erreicht die Claude API nicht.');
    expect(valueOf('Betrag')).toBe('');
  });

  it('is not offered without a key', async () => {
    const { calls } = installMockApi([]);
    show(<FuelEntryForm onSubmit={async () => undefined} />);
    await vi.waitFor(() => expect(calls.some((call) => call.url === '/api/receipts')).toBe(true));
    expect(screen.queryByLabelText('Beleg fotografieren')).toBeNull();
  });
});
