import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';

let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext();
});

afterEach(async () => {
  await ctx.close();
});

const golf = {
  make: 'Volkswagen',
  model: 'Golf VII',
  variant: 'GTI Performance',
  vin: 'wvwzzzauzhw123456',
  hsn: '0603',
  tsn: 'bhg',
  firstRegistration: '2017-03-14',
  engineCode: 'chha',
  powerKw: 169,
  mileageKm: 98420,
  licensePlate: ' xx-vg 123 ',
};

async function create(body: Record<string, unknown> = golf) {
  return ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: body });
}

describe('vehicles API', () => {
  it('creates a vehicle and normalizes its fields', async () => {
    const res = await create();
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toMatchObject({
      make: 'Volkswagen',
      vin: 'WVWZZZAUZHW123456',
      tsn: 'BHG',
      engineCode: 'CHHA',
      licensePlate: 'XX-VG 123',
      coverFileId: null,
      sideViewFileId: null,
    });
    expect(body.id).toEqual(expect.any(String));
  });

  it('lists vehicles in creation order', async () => {
    await create();
    await create({ make: 'Audi', model: 'A3' });
    const res = await ctx.app.inject({ method: 'GET', url: '/api/vehicles' });
    expect(res.json().map((v: { model: string }) => v.model)).toEqual(['Golf VII', 'A3']);
  });

  it.each([
    ['missing model', { make: 'VW' }],
    ['blank make', { make: '   ', model: 'Golf' }],
    ['VIN with forbidden letter O', { make: 'VW', model: 'Golf', vin: 'WVWZZZAUZHW12345O' }],
    ['VIN too short', { make: 'VW', model: 'Golf', vin: 'WVW123' }],
    ['HSN with letters', { make: 'VW', model: 'Golf', hsn: '06A3' }],
    ['negative mileage', { make: 'VW', model: 'Golf', mileageKm: -1 }],
    ['invalid date', { make: 'VW', model: 'Golf', firstRegistration: '14.03.2017' }],
  ])('rejects %s', async (_name, body) => {
    const res = await create(body);
    expect(res.statusCode).toBe(400);
  });

  it('gets, updates and deletes a vehicle', async () => {
    const { id } = (await create()).json();

    const got = await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${id}` });
    expect(got.json()).toMatchObject({ id, model: 'Golf VII' });

    const patched = await ctx.app.inject({ method: 'PATCH', url: `/api/vehicles/${id}`, payload: { mileageKm: 99000, notes: '' } });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ mileageKm: 99000, notes: null, model: 'Golf VII' });

    const deleted = await ctx.app.inject({ method: 'DELETE', url: `/api/vehicles/${id}` });
    expect(deleted.statusCode).toBe(204);
    const gone = await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${id}` });
    expect(gone.statusCode).toBe(404);
  });

  it('keeps body type and length and notes in the history when they change', async () => {
    const { id, bodyType, lengthMm } = (await create()).json();
    expect({ bodyType, lengthMm }).toEqual({ bodyType: null, lengthMm: null });

    await ctx.app.inject({ method: 'PATCH', url: `/api/vehicles/${id}`, payload: { bodyType: 'hatchback', lengthMm: 4268 } });
    const got = await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${id}` });
    expect(got.json()).toMatchObject({ bodyType: 'hatchback', lengthMm: 4268 });
    const [latest] = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${id}/changes` })).json();
    expect(latest.diff).toEqual({ bodyType: [null, 'hatchback'], lengthMm: [null, 4268] });
  });

  it('rejects blanking the model on update', async () => {
    const { id } = (await create()).json();
    const res = await ctx.app.inject({ method: 'PATCH', url: `/api/vehicles/${id}`, payload: { model: '  ' } });
    expect(res.statusCode).toBe(400);
  });

  it('returns 404 for unknown vehicles', async () => {
    for (const [method, payload] of [['GET'], ['PATCH', { notes: 'x' }], ['DELETE']] as const) {
      const res = await ctx.app.inject({ method, url: '/api/vehicles/unknown', payload });
      expect(res.statusCode).toBe(404);
    }
  });

  it('raises the mileage, but does not lower it', async () => {
    const { id } = (await create()).json();
    const read = async (mileageKm: number) => {
      const res = await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${id}/mileage`, payload: { mileageKm } });
      return res.json().mileageKm;
    };
    expect(await read(200_000)).toBe(200_000);
    expect(await read(199_000)).toBe(200_000);
  });
});
