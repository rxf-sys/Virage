import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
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

describe('smaller versions of photos', () => {
  const photo = () => sharp({ create: { width: 2000, height: 1000, channels: 3, background: 'red' } }).withExif({ IFD0: { Copyright: 'me' } }).jpeg().toBuffer();
  const get = (id: string, query = '') => ctx.app.inject({ method: 'GET', url: `/api/files/${id}${query}` });

  it('delivers a photo in the width that was asked for, without its metadata', async () => {
    const { id } = (await upload('car.jpg', 'image/jpeg', await photo())).json();
    const [res, second] = await Promise.all([get(id, '?w=480'), get(id, '?w=480')]);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(second.rawPayload).toEqual(res.rawPayload);
    const image = await sharp(res.rawPayload).metadata();
    expect([image.width, image.height, image.exif]).toEqual([480, 240, undefined]);
    expect((await get(id, '?w=5')).statusCode).toBe(400);
    expect((await sharp((await get(id)).rawPayload).metadata()).width).toBe(2000);
  });

  it('sends the original when it cannot be read', async () => {
    const { id } = (await upload('broken.png', 'image/png', PNG)).json();
    const res = await get(id, '?w=480');
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.rawPayload).toEqual(PNG);
  });

  it('removes them together with the photo and the vehicle', async () => {
    const stored = () => fs.globSync('cache/thumbnails/**/*.webp', { cwd: ctx.dir }).length;
    const [first, second] = [(await upload('a.jpg', 'image/jpeg', await photo())).json(), (await upload('b.jpg', 'image/jpeg', await photo())).json()];
    await get(first.id, '?w=480');
    await get(first.id, '?w=960');
    await get(second.id, '?w=480');
    expect(stored()).toBe(3);
    await ctx.app.inject({ method: 'DELETE', url: `/api/files/${first.id}` });
    expect(stored()).toBe(1);
    await ctx.app.inject({ method: 'DELETE', url: `/api/vehicles/${vehicleId}` });
    expect(stored()).toBe(0);
  });
});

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

  it('stores a side view separately from the photos and replaces the previous one', async () => {
    const first = await upload('side.png', 'image/png', PNG, '?kind=sideview');
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ kind: 'sideview' });
    const vehicle = await getVehicle();
    expect(vehicle.sideViewFileId).toBe(first.json().id);
    expect(vehicle.coverFileId).toBeNull();

    const second = (await upload('side2.png', 'image/png', PNG, '?kind=sideview')).json();
    expect((await getVehicle()).sideViewFileId).toBe(second.id);
    const list = (await ctx.app.inject({ method: 'GET', url: `/api/vehicles/${vehicleId}/files` })).json();
    expect(list.filter((f: { kind: string }) => f.kind === 'sideview').map((f: { id: string }) => f.id)).toEqual([second.id]);
    expect((await ctx.app.inject({ method: 'GET', url: first.json().url })).statusCode).toBe(404);

    expect((await ctx.app.inject({ method: 'DELETE', url: `/api/files/${second.id}` })).statusCode).toBe(204);
    expect((await getVehicle()).sideViewFileId).toBeNull();
  });

  it('accepts only images as side view', async () => {
    expect((await upload('x.pdf', 'application/pdf', PDF, '?kind=sideview')).statusCode).toBe(415);
    expect((await upload('x.png', 'image/png', PNG, '?kind=photo')).statusCode).toBe(400);
  });

  it('goes by the content, not by the claimed type', async () => {
    const mislabelled = await upload('photo.jpg', 'image/jpeg', PNG);
    expect(mislabelled.json()).toMatchObject({ kind: 'photo', mimeType: 'image/png' });

    const html = await upload('photo.png', 'image/png', Buffer.from('<script>alert(1)</script>'));
    expect(html.statusCode).toBe(415);
    expect((await upload('empty.pdf', 'application/pdf', Buffer.alloc(0))).statusCode).toBe(415);
    // Rejected uploads leave nothing behind.
    expect(fs.readdirSync(path.join(ctx.uploadsDir, vehicleId))).toHaveLength(1);
  });

  it('rejects unsupported file types and unknown categories', async () => {
    expect((await upload('notes.txt', 'text/plain', Buffer.from('hi'))).statusCode).toBe(415);
    expect((await upload('x.pdf', 'application/pdf', PDF, '?category=secret')).statusCode).toBe(400);
  });

  it('sets an expiry date on documents and lists expiring documents by urgency', async () => {
    const insurance = (await upload('versicherung.pdf', 'application/pdf', PDF, '?category=insurance')).json();
    const report = (await upload('hu.pdf', 'application/pdf', PDF, '?category=inspection')).json();
    const photo = (await upload('a.png', 'image/png', PNG)).json();
    expect(insurance).toMatchObject({ expiresOn: null, due: null });

    const patch = (id: string, payload: object) => ctx.app.inject({ method: 'PATCH', url: `/api/files/${id}`, payload });
    const later = await patch(insurance.id, { expiresOn: '2099-12-31' });
    expect(later.json()).toMatchObject({ expiresOn: '2099-12-31', due: { status: 'ok', nextDate: '2099-12-31' } });
    expect((await patch(report.id, { expiresOn: '2020-01-31' })).json().due.status).toBe('overdue');
    expect((await patch(photo.id, { expiresOn: '2099-01-01' })).statusCode).toBe(400);
    expect((await patch(report.id, { expiresOn: 'bald' })).statusCode).toBe(400);
    expect((await patch('missing', { expiresOn: null })).statusCode).toBe(404);

    const expiring = (await ctx.app.inject({ method: 'GET', url: '/api/documents/expiring' })).json();
    expect(expiring.map((d: { originalName: string }) => d.originalName)).toEqual(['hu.pdf', 'versicherung.pdf']);
    expect(expiring[0]).toMatchObject({ vehicleLabel: 'VW Golf', vehiclePlate: null });

    await patch(report.id, { expiresOn: null });
    const remaining = (await ctx.app.inject({ method: 'GET', url: '/api/documents/expiring' })).json();
    expect(remaining).toHaveLength(1);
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
