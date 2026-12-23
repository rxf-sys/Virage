import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext();
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });
const addVehicle = async () => (await inject('POST', '/api/vehicles', { make: 'Volkswagen', model: 'Golf VII' })).json().id as string;
const oil = { name: ' Motoröl 5W-30 ', unit: 'litre', amountMilli: 5000, minAmountMilli: 4000 };

describe('stock API', () => {
  it('puts in and takes out, but not more than there is', async () => {
    const { id, name } = (await inject('POST', '/api/stock', oil)).json();
    expect(name).toBe('Motoröl 5W-30');
    expect((await inject('POST', `/api/stock/${id}/move`, { changeMilli: -4500 })).json().amountMilli).toBe(500);
    expect((await inject('POST', `/api/stock/${id}/move`, { changeMilli: -501 })).statusCode).toBe(409);
    expect((await inject('POST', `/api/stock/${id}/move`, { changeMilli: 1000 })).json().amountMilli).toBe(1500);
    expect((await inject('POST', `/api/stock/${id}/move`, { changeMilli: 0 })).statusCode).toBe(400);
  });

  it('updates, deletes and checks', async () => {
    const vehicleId = await addVehicle();
    const { id } = (await inject('POST', '/api/stock', { ...oil, vehicleId })).json();
    expect((await inject('PATCH', `/api/stock/${id}`, { place: 'Regal 2' })).json()).toMatchObject({ place: 'Regal 2', vehicleId, amountMilli: 5000 });
    expect((await inject('PATCH', `/api/stock/${id}`, { vehicleId: 'unknown' })).statusCode).toBe(400);
    expect((await inject('POST', '/api/stock', { name: 'Filter', unit: 'piece' })).statusCode).toBe(400);
    expect((await inject('POST', '/api/stock/unknown/move', { changeMilli: 1 })).statusCode).toBe(404);

    // What is on the shelf stays when the vehicle is gone.
    await inject('DELETE', `/api/vehicles/${vehicleId}`);
    expect((await inject('GET', '/api/stock')).json()).toMatchObject([{ id, vehicleId: null }]);
    expect((await inject('DELETE', `/api/stock/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/stock/${id}`)).statusCode).toBe(404);
  });
});

describe('shopping list', () => {
  it('lists planned parts of open projects and ordered parts of all', async () => {
    const vehicleId = await addVehicle();
    const addProject = async (title: string) => (await inject('POST', `/api/vehicles/${vehicleId}/projects`, { title })).json().id as string;
    const [open, done] = [await addProject('Stage 1'), await addProject('Fahrwerk')];
    for (const [project, name, status] of [
      [open, 'Downpipe', 'planned'],
      [open, 'Ansaugung', 'installed'],
      [done, 'Domlager', 'ordered'],
      [done, 'Federn', 'planned'],
    ]) {
      await inject('POST', `/api/projects/${project}/parts`, { name, status });
    }
    await inject('PATCH', `/api/projects/${done}`, { status: 'done' });
    const list = (await inject('GET', '/api/shopping-list')).json() as { name: string }[];
    expect(list.map((item) => item.name)).toEqual(['Downpipe', 'Domlager']);
    expect(list[0]).toMatchObject({ projectTitle: 'Stage 1', vehicleLabel: 'Volkswagen Golf VII' });
  });
});
