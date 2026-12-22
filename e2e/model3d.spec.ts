import fs from 'node:fs';
import path from 'node:path';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

/** A red box, compressed with Draco. The default car is blue. */
const MODEL = fs.readFileSync(path.join(import.meta.dirname, 'fixtures/draco-box.glb'));

async function createVehicle(request: APIRequestContext) {
  const res = await request.post('/api/vehicles', { data: { make: 'Test', model: '3D' } });
  return ((await res.json()) as { id: string }).id;
}

async function uploadModel(request: APIRequestContext, vehicleId: string) {
  const res = await request.post(`/api/vehicles/${vehicleId}/files`, {
    multipart: { file: { name: 'golf.glb', mimeType: 'model/gltf-binary', buffer: MODEL } },
  });
  expect(res.status()).toBe(201);
}

/** Share of the 3D stage covered by the red test model. */
async function redShare(page: Page) {
  const png = (await page.locator('.garage3d__stage').screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 35 && pixels[i + 1]! < pixels[i]! * 0.6 && pixels[i + 2]! < pixels[i]! * 0.6) red++;
    return red / (image.width * image.height);
  }, png);
}

const expectModel = (page: Page) => expect.poll(() => redShare(page), { timeout: 15_000 }).toBeGreaterThan(0.2);
const expectDefaultCar = async (page: Page) => {
  await page.locator('canvas').waitFor();
  expect(await redShare(page)).toBeLessThan(0.01);
};
const loseContext = (page: Page) =>
  page.evaluate(() => document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());

test('shows a Draco compressed model without contacting other hosts', async ({ page, request, baseURL }) => {
  const id = await createVehicle(request);
  await uploadModel(request, id);
  const foreign: string[] = [];
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(baseURL!) && foreign.push(r.url()));
  await page.goto(`/vehicles/${id}`);
  await expectModel(page);
  expect(foreign).toEqual([]);
});

test('shows a model uploaded elsewhere after returning to the open page', async ({ page, request }) => {
  const id = await createVehicle(request);
  await page.goto(`/vehicles/${id}`);
  await expectDefaultCar(page);
  await uploadModel(request, id);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expectModel(page);
});

for (const [what, url] of [['model', '**/api/files/*'], ['decoder', '**/*draco*']] as const) {
  test(`reports a failed ${what} download and recovers on retry`, async ({ page, request }) => {
    const id = await createVehicle(request);
    await uploadModel(request, id);
    await page.route(url, (route) => route.abort());
    await page.goto(`/vehicles/${id}`);
    await expect(page.getByRole('alert')).toContainText('konnte nicht geladen werden');
    await page.unroute(url);
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expectModel(page);
  });
}

test('rebuilds the scene after the browser drops the WebGL context', async ({ page, request }) => {
  const id = await createVehicle(request);
  await uploadModel(request, id);
  await page.goto(`/vehicles/${id}`);
  await expectModel(page);
  await loseContext(page);
  await expectModel(page);
  await loseContext(page);
  await page.getByRole('button', { name: '3D-Ansicht neu laden' }).click();
  await expectModel(page);
});
