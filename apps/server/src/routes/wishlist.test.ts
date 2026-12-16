import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'Volkswagen', model: 'Golf VII' } })).json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

describe('wish list API', () => {
  it('lists items by priority with totals against the budget', async () => {
    await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, { name: 'Felgen', priceCents: 30_000, quantity: 4, priority: 'low' });
    const downpipe = await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, {
      name: ' Downpipe ',
      brand: 'Milltek',
      url: 'https://example.com/downpipe',
      priceCents: 89_900,
      priority: 'high',
    });
    expect(downpipe.statusCode).toBe(201);
    expect(downpipe.json()).toMatchObject({ name: 'Downpipe', quantity: 1, category: 'other' });
    await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, { name: 'Sitze' });
    await inject('PATCH', `/api/vehicles/${vehicleId}`, { wishlistBudgetCents: 200_000 });

    const list = (await inject('GET', `/api/vehicles/${vehicleId}/wishlist`)).json();
    expect(list.items.map((i: { name: string }) => i.name)).toEqual(['Downpipe', 'Sitze', 'Felgen']);
    expect(list).toMatchObject({ budgetCents: 200_000, totalCents: 209_900, unpricedCount: 1 });
  });

  it('updates, deletes and validates items', async () => {
    const id = (await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, { name: 'Felgen', url: '' })).json().id;
    expect((await inject('PATCH', `/api/wishlist/${id}`, { priority: 'high', priceCents: 1000 })).json()).toMatchObject({ priority: 'high', url: null });
    expect((await inject('PATCH', `/api/wishlist/${id}`, { url: 'ftp://x' })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, { name: '  ' })).statusCode).toBe(400);
    expect((await inject('DELETE', `/api/wishlist/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/wishlist/${id}`)).statusCode).toBe(404);
  });

  it('moves a wish into a project as a planned part', async () => {
    const wish = (
      await inject('POST', `/api/vehicles/${vehicleId}/wishlist`, {
        name: 'Downpipe',
        brand: 'Milltek',
        category: 'exhaust',
        url: 'https://example.com/downpipe',
        priceCents: 89_900,
      })
    ).json();
    const project = (await inject('POST', `/api/vehicles/${vehicleId}/projects`, { title: 'Abgasanlage' })).json();
    const other = (await inject('POST', '/api/vehicles', { make: 'Audi', model: 'A3' })).json();
    const foreign = (await inject('POST', `/api/vehicles/${other.id}/projects`, { title: 'Fremd' })).json();

    expect((await inject('POST', `/api/wishlist/${wish.id}/move`, { projectId: foreign.id })).statusCode).toBe(400);
    const moved = await inject('POST', `/api/wishlist/${wish.id}/move`, { projectId: project.id });
    expect(moved.statusCode).toBe(201);
    expect(moved.json()).toMatchObject({ name: 'Downpipe', status: 'planned', category: 'exhaust', priceCents: 89_900, notes: 'https://example.com/downpipe' });
    expect((await inject('GET', `/api/vehicles/${vehicleId}/wishlist`)).json().items).toEqual([]);
    const detail = (await inject('GET', `/api/projects/${project.id}`)).json();
    expect(detail.parts.map((p: { name: string }) => p.name)).toEqual(['Downpipe']);
  });
});
