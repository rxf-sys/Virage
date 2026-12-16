import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PDF = Buffer.from('%PDF-1.4\n%test\n');

beforeEach(async () => {
  ctx = await createTestContext();
  const res = await ctx.app.inject({ method: 'POST', url: '/api/vehicles', payload: { make: 'VW', model: 'Golf' } });
  vehicleId = res.json().id;
});

afterEach(async () => {
  await ctx.close();
});

async function upload(name: string, type: string, content: Buffer, query = '') {
  const { payload, headers } = multipartFile(name, type, content);
  return ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/files${query}`, payload, headers });
}

const getVehicle = async () => (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}` })).json();

describe('files API', () => {
  it('stores a photo, makes it the cover and serves it back', async () => {
    const res = await upload('front.png', 'image/png', PNG);
    expect(res.statusCode).toBe(201);
    const file = res.json();
    expect(file).toMatchObject({ kind: 'photo', category: null, originalName: 'front.png', sizeBytes: PNG.length });
    expect(file).not.toHaveProperty('storageName');
    expect((await getVehicle()).coverFileId).toBe(file.id);

    const download = await ctx.app.inject({ method: 'GET', url: file.url });
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toBe('image/png');
    expect(download.rawPayload.equals(PNG)).toBe(true);
  });

  it('keeps the first photo as cover when more are added', async () => {
    const first = (await upload('a.png', 'image/png', PNG)).json();
    await upload('b.png', 'image/png', PNG);
    expect((await getVehicle()).coverFileId).toBe(first.id);
  });

  it('stores documents with a category', async () => {
    const res = await upload('gutachten.pdf', 'application/pdf', PDF, '?category=approval');
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ kind: 'document', category: 'approval' });
    expect((await getVehicle()).coverFileId).toBeNull();
  });

  it('rejects unsupported file types and unknown categories', async () => {
    expect((await upload('notes.txt', 'text/plain', Buffer.from('hi'))).statusCode).toBe(415);
    expect((await upload('x.pdf', 'application/pdf', PDF, '?category=secret')).statusCode).toBe(400);
  });

  it('lists files of a vehicle', async () => {
    await upload('a.png', 'image/png', PNG);
    await upload('b.pdf', 'application/pdf', PDF);
    const res = await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/files` });
    expect(res.json()).toHaveLength(2);
  });

  it('deleting the cover photo clears the cover and removes the file', async () => {
    const file = (await upload('a.png', 'image/png', PNG)).json();
    const dir = path.join(ctx.uploadsDir, vehicleId);
    expect(fs.readdirSync(dir)).toHaveLength(1);

    const res = await ctx.app.inject({ method: 'DELETE', url: file.url });
    expect(res.statusCode).toBe(204);
    expect((await getVehicle()).coverFileId).toBeNull();
    expect(fs.readdirSync(dir)).toHaveLength(0);
  });

  it('deleting a vehicle removes its files from disk', async () => {
    await upload('a.png', 'image/png', PNG);
    await ctx.app.inject({ method: 'DELETE', url: `/api/vehicles/${vehicleId}` });
    expect(fs.existsSync(path.join(ctx.uploadsDir, vehicleId))).toBe(false);
  });

  it('sets the cover only to a photo of the same vehicle', async () => {
    const photo = (await upload('a.png', 'image/png', PNG)).json();
    const doc = (await upload('b.pdf', 'application/pdf', PDF)).json();
    const put = (fileId: string | null) =>
      ctx.app.inject({ method: 'PUT', url: `/api/vehicles/${vehicleId}/cover`, payload: { fileId } });

    expect((await put(doc.id)).statusCode).toBe(400);
    expect((await put(null)).json().coverFileId).toBeNull();
    expect((await put(photo.id)).json().coverFileId).toBe(photo.id);
  });

  it('returns 404 for uploads to unknown vehicles', async () => {
    const { payload, headers } = multipartFile('a.png', 'image/png', PNG);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/vehicles/unknown/files', payload, headers });
    expect(res.statusCode).toBe(404);
  });
});
