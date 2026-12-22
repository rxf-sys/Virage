import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'VW', model: 'Golf' } })).json().id;
});

afterEach(async () => {
  await ctx.close();
});

async function createPart(forVehicle = vehicleId) {
  const project = (await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${forVehicle}/projects`, payload: { title: 'Fahrwerk' } })).json();
  return (await ctx.app.inject({ method: 'POST', url: `/api/projects/${project.id}/parts`, payload: { name: 'Gewindefahrwerk' } })).json();
}

const create = (payload: Record<string, unknown>) => ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/hotspots`, payload });

describe('hotspots API', () => {
  it('creates, lists, updates and deletes hotspots with their linked part', async () => {
    const part = await createPart();
    const res = await create({ label: ' Federbein vorne ', x: 1.2, y: 0.4, z: -0.7, partId: part.id, note: '' });
    expect(res.statusCode).toBe(201);
    const hotspot = res.json();
    expect(hotspot).toMatchObject({
      label: 'Federbein vorne',
      note: null,
      position: [1.2, 0.4, -0.7],
      part: { id: part.id, name: 'Gewindefahrwerk', status: 'planned', projectId: part.projectId },
    });

    const vehicleParts = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/parts` })).json();
    expect(vehicleParts.map((p: { id: string }) => p.id)).toEqual([part.id]);

    await create({ label: 'Auspuff', x: -2, y: 0.3, z: 0 });
    const list = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/hotspots` })).json();
    expect(list.map((h: { label: string }) => h.label)).toEqual(['Federbein vorne', 'Auspuff']);
    expect(list[1].part).toBeNull();

    const patched = await ctx.app.inject({ method: 'PATCH', url: `/api/hotspots/${hotspot.id}`, payload: { partId: null, y: 0.5 } });
    expect(patched.json()).toMatchObject({ part: null, position: [1.2, 0.5, -0.7] });

    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/hotspots/${hotspot.id}` })).statusCode).toBe(204);
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/hotspots/${hotspot.id}` })).statusCode).toBe(404);
  });

  it('rejects parts of other vehicles, blank labels and out-of-range coordinates', async () => {
    const other = (await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'Audi', model: 'S3' } })).json();
    const foreignPart = await createPart(other.id);
    expect((await create({ label: 'X', x: 0, y: 0, z: 0, partId: foreignPart.id })).statusCode).toBe(400);
    expect((await create({ label: '   ', x: 0, y: 0, z: 0 })).statusCode).toBe(400);
    expect((await create({ label: 'X', x: 0, y: 900, z: 0 })).statusCode).toBe(400);
    expect((await create({ label: 'X', x: 0 })).statusCode).toBe(400);
    const missing = await ctx.app.inject({ method: 'POST', url: '/api/vehicles/nope/hotspots', payload: { label: 'X', x: 0, y: 0, z: 0 } });
    expect(missing.statusCode).toBe(404);
  });

  it('keeps the hotspot when its part is deleted', async () => {
    const part = await createPart();
    const hotspot = (await create({ label: 'Fahrwerk', x: 0, y: 0, z: 0, partId: part.id })).json();
    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/parts/${part.id}` })).statusCode).toBe(204);
    const list = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/hotspots` })).json();
    expect(list).toEqual([expect.objectContaining({ id: hotspot.id, part: null })]);
  });
});

describe('3D model upload', () => {
  const glb = Buffer.concat([Buffer.from('glTF'), Buffer.from([2, 0, 0, 0, 20, 0, 0, 0]), Buffer.alloc(8)]);
  const upload = (name: string, mime: string, content: Buffer) => {
    const { payload, headers } = multipartFile(name, mime, content);
    return ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/files`, payload, headers });
  };

  it('accepts .glb files sent as octet-stream and stores them as models', async () => {
    const res = await upload('golf.glb', 'application/octet-stream', glb);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ kind: 'model', mimeType: 'model/gltf-binary', category: null });
    const vehicle = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}` })).json();
    expect(vehicle.coverFileId).toBeNull();
  });

  it('rejects files that only pretend to be glb', async () => {
    expect((await upload('fake.glb', 'application/octet-stream', Buffer.from('not a model'))).statusCode).toBe(415);
  });

  it('recognises a model by its content even without the .glb extension', async () => {
    expect((await upload('golf.bin', 'application/octet-stream', glb)).json()).toMatchObject({ kind: 'model', mimeType: 'model/gltf-binary' });
  });
});
