import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/vehicles',
    payload: { make: 'Volkswagen', model: 'Golf VII', mileageKm: 98000, licensePlate: 'M-VG 245' },
  });
  vehicleId = res.json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

const oilChange = { type: 'oil', title: 'Ölwechsel 5W-30', date: '2026-12-01', mileageKm: 98500, costCents: 14_900, workshop: 'Selbst' };

describe('maintenance API', () => {
  it('records a service, completes matching reminders and raises the mileage', async () => {
    const reminder = (
      await inject('POST', `/api/vehicles/${vehicleId}/reminders`, {
        type: 'oil',
        title: ' Ölwechsel ',
        intervalMonths: 12,
        intervalKm: 15000,
        lastDoneDate: '2025-11-01',
        lastDoneKm: 83000,
      })
    ).json();
    expect(reminder).toMatchObject({ title: 'Ölwechsel', vehicleLabel: 'Volkswagen Golf VII', vehiclePlate: 'M-VG 245' });
    expect(reminder.due).toMatchObject({ nextDate: '2026-11-01', nextKm: 98000, kmLeft: 0, status: 'overdue' });

    const res = await inject('POST', `/api/vehicles/${vehicleId}/service`, oilChange);
    expect(res.statusCode).toBe(201);

    const [updated] = (await inject('GET', `/api/vehicles/${vehicleId}/reminders`)).json();
    expect(updated).toMatchObject({ lastDoneDate: '2026-12-01', lastDoneKm: 98500 });
    expect(updated.due).toMatchObject({ nextDate: '2027-12-01', nextKm: 113500 });
    expect((await inject('GET', `/api/vehicles/${vehicleId}`)).json().mileageKm).toBe(98500);

    const log = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json();
    expect(log.slice(0, 3).map((c: { entity: string }) => c.entity)).toEqual(['vehicle', 'reminder', 'service']);
  });

  it('does not move a reminder back for an older entry or a generic repair', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'oil', title: 'Öl', intervalMonths: 12, lastDoneDate: '2026-11-01' });
    await inject('POST', `/api/vehicles/${vehicleId}/service`, { ...oilChange, date: '2026-01-01', mileageKm: 90000 });
    await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'repair', title: 'Reparatur', dueDate: '2027-01-01' });
    await inject('POST', `/api/vehicles/${vehicleId}/service`, { type: 'repair', title: 'Fensterheber', date: '2026-12-10' });
    const list = (await inject('GET', `/api/vehicles/${vehicleId}/reminders`)).json();
    expect(list.find((r: { type: string }) => r.type === 'oil').lastDoneDate).toBe('2026-11-01');
    expect(list.find((r: { type: string }) => r.type === 'repair').lastDoneDate).toBeNull();
    // Lower mileage than the vehicle never reduces it.
    expect((await inject('GET', `/api/vehicles/${vehicleId}`)).json().mileageKm).toBe(98000);
  });

  it('completes only the reminder that a service was entered for, whatever its type is', async () => {
    const add = async (type: string, title: string) =>
      (await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type, title, intervalMonths: 12, dueDate: '2026-01-01' })).json().id;
    const [air, pollen, wash] = [await add('filters', 'Luftfilter'), await add('filters', 'Pollenfilter'), await add('other', 'Unterbodenwäsche')];
    const service = (type: string, reminderId: string) =>
      inject('POST', `/api/vehicles/${vehicleId}/service`, { type, title: 'Erledigt', date: '2026-02-01', mileageKm: 95_000, reminderId });
    const lastDone = async () => {
      const list = (await inject('GET', `/api/vehicles/${vehicleId}/reminders`)).json<{ id: string; lastDoneDate: string | null }[]>();
      return [air, pollen, wash].map((id) => list.find((r) => r.id === id)?.lastDoneDate);
    };

    await service('filters', air);
    expect(await lastDone()).toEqual(['2026-02-01', null, null]);
    const entry = await service('other', wash);
    expect(await lastDone()).toEqual(['2026-02-01', null, '2026-02-01']);
    expect(entry.json()).not.toHaveProperty('reminderId');
    // Entered without a connection, and the reminder was deleted until it could be sent.
    await inject('DELETE', `/api/reminders/${pollen}`);
    expect((await service('filters', pollen)).statusCode).toBe(201);
  });

  it('lists reminders across vehicles by urgency', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'hu', title: 'HU', dueDate: '2099-01-01' });
    await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'tires', title: 'Reifen', dueDate: '2000-01-01' });
    const list = (await inject('GET', '/api/reminders')).json();
    expect(list.map((r: { title: string }) => r.title)).toEqual(['Reifen', 'HU']);
    expect(list[0].due.status).toBe('overdue');
  });

  it('starts a new day at midnight where the user is', async () => {
    vi.stubEnv('TZ', 'Europe/Berlin');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T23:30:00Z') });
    await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'hu', title: 'HU', dueDate: '2026-12-29' });
    const [reminder] = (await inject('GET', '/api/reminders')).json();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    expect(reminder.due.daysLeft).toBe(0);
  });

  it('validates input, links only own files and returns 404 for unknown ids', async () => {
    expect((await inject('POST', `/api/vehicles/${vehicleId}/service`, { ...oilChange, date: '01.12.2026' })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/service`, { ...oilChange, type: 'wash' })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/service`, { ...oilChange, fileId: 'nope' })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'oil', title: 'X', intervalKm: 5 })).statusCode).toBe(400);
    expect((await inject('POST', '/api/vehicles/missing/service', oilChange)).statusCode).toBe(404);
    expect((await inject('PATCH', '/api/service/missing', { title: 'X' })).statusCode).toBe(404);
    expect((await inject('DELETE', '/api/reminders/missing')).statusCode).toBe(404);
  });

  it('updates and deletes entries and reminders', async () => {
    const entry = (await inject('POST', `/api/vehicles/${vehicleId}/service`, oilChange)).json();
    const patched = (await inject('PATCH', `/api/service/${entry.id}`, { costCents: 12_900, workshop: '  ' })).json();
    expect(patched).toMatchObject({ costCents: 12_900, workshop: null });
    expect((await inject('DELETE', `/api/service/${entry.id}`)).statusCode).toBe(204);
    expect((await inject('GET', `/api/vehicles/${vehicleId}/service`)).json()).toEqual([]);

    const reminder = (await inject('POST', `/api/vehicles/${vehicleId}/reminders`, { type: 'hu', title: 'HU', dueDate: '2099-01-01' })).json();
    const moved = (await inject('PATCH', `/api/reminders/${reminder.id}`, { dueDate: '2000-01-01' })).json();
    expect(moved.due.status).toBe('overdue');
    expect((await inject('DELETE', `/api/reminders/${reminder.id}`)).statusCode).toBe(204);
  });

  it('summarises costs per vehicle and overall', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/service`, oilChange);
    const project = (await inject('POST', `/api/vehicles/${vehicleId}/projects`, { title: 'Stage 1' })).json();
    await inject('POST', `/api/projects/${project.id}/parts`, { name: 'Downpipe', priceCents: 89_900, status: 'installed', installedAt: '2026-06-01' });
    const { running, ...costs } = (await inject('GET', `/api/vehicles/${vehicleId}/costs`)).json();
    expect(running).toBeNull();
    expect(costs).toMatchObject({ totalServiceCents: 14_900, totalPartsCents: 89_900, byYear: [{ year: 2026 }] });
    expect((await inject('GET', '/api/costs')).json()).toMatchObject(costs);
  });

  it('lists recent service entries across vehicles', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/service`, oilChange);
    const list = (await inject('GET', '/api/service')).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ vehicleLabel: 'Volkswagen Golf VII', vehiclePlate: 'M-VG 245' });
  });

  it('stores an entry once when the app sends it again', async () => {
    const id = '7b0a1a7e-6f0e-4a55-9b57-0f4f6f2f1a12';
    const url = `/api/vehicles/${vehicleId}/service`;
    for (let i = 0; i < 2; i++) expect((await inject('POST', url, { ...oilChange, id })).json().id).toBe(id);
    expect((await inject('GET', url)).json()).toHaveLength(1);
  });
});
