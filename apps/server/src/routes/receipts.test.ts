import http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createReceiptReader } from '../receipts.js';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

interface ApiRequest {
  model: string;
  messages: { content: { type: string; source?: { data: string } }[] }[];
}

let ctx: TestContext;
let api: http.Server;
let requests: ApiRequest[];
let answer: { status: number; body: unknown };

const message = (values: unknown, stop_reason = 'end_turn') => ({
  status: 200,
  body: { id: 'msg_1', type: 'message', role: 'assistant', model: 'test-model', stop_reason, content: [{ type: 'text', text: typeof values === 'string' ? values : JSON.stringify(values) }], usage: { input_tokens: 1, output_tokens: 1 } },
});
const FUEL = { date: '2026-03-14', litres: 45.23, totalEuros: 81.37, station: ' Aral\nMünchen ', mileageKm: 78_450 };

/** A large photo that says where it was taken. */
const photo = () =>
  sharp({ create: { width: 3000, height: 1000, channels: 3, background: '#fff' } })
    .withExif({ IFD0: { ImageDescription: 'taken at home' } })
    .jpeg()
    .toBuffer();

async function read(kind: string, file: Buffer, name = 'receipt.jpg') {
  return ctx.app.inject({ method: 'POST', url: `/api/receipts/${kind}`, ...multipartFile(name, 'image/jpeg', file) });
}

beforeEach(async () => {
  requests = [];
  answer = message(FUEL);
  api = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      requests.push(JSON.parse(Buffer.concat(chunks).toString()) as ApiRequest);
      response.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  const baseURL = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  ctx = await createTestContext({ readReceipt: createReceiptReader({ apiKey: 'test-key', model: 'test-model', baseURL }) });
});

afterEach(async () => {
  await ctx.close();
  await new Promise((resolve) => api.close(resolve));
});

describe('receipts', () => {
  it('reads a fuel receipt and stores nothing', async () => {
    const response = await read('fuel', await photo());
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ date: '2026-03-14', volumeMl: 45_230, totalCents: 8137, station: 'Aral München', mileageKm: 78_450 });
    expect((await ctx.app.inject('/api/vehicles')).json()).toEqual([]);
  });

  it('sends the photo alone, smaller and without metadata', async () => {
    const original = await photo();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    await read('fuel', original, 'home-address.jpg');
    expect(requests).toHaveLength(1);
    expect(requests[0]!.model).toBe('test-model');
    expect(JSON.stringify(requests[0])).not.toContain('home-address');
    const image = requests[0]!.messages[0]!.content.find((block) => block.type === 'image')!;
    const sent = await sharp(Buffer.from(image.source!.data, 'base64')).metadata();
    expect(sent).toMatchObject({ format: 'jpeg', width: 2000 });
    expect(sent.exif).toBeUndefined();
  });

  it('reads a workshop invoice and drops what cannot be right', async () => {
    answer = message({ type: 'brakes', title: 'Bremsbeläge vorne', date: '14.03.2026', mileageKm: -5, totalEuros: 219, workshop: '' });
    expect((await read('service', await photo())).json()).toEqual({ type: 'brakes', title: 'Bremsbeläge vorne', date: null, mileageKm: null, costCents: 21_900, workshop: null });
  });

  it('says so when there is no receipt on the photo', async () => {
    answer = message({ date: null, litres: null, totalEuros: null, station: null, mileageKm: null });
    const response = await read('fuel', await photo());
    expect(response.statusCode).toBe(422);
    expect(response.json().message).toContain('kein Beleg');
  });

  it.each(['max_tokens', 'refusal'])('does not use an answer that ended with %s', async (reason) => {
    answer = message('{"date":"2026-0', reason);
    const response = await read('fuel', await photo());
    expect(response.statusCode).toBe(424);
    expect(response.json().message).toContain(reason);
  });

  it.each([
    [401, 'ANTHROPIC_API_KEY'],
    [404, 'ANTHROPIC_MODEL'],
    [400, 'meldet einen Fehler'],
  ])('explains status %i of the API', async (status, text) => {
    answer = { status, body: { type: 'error', error: { type: 'some_error', message: 'reason' } } };
    const response = await read('fuel', await photo());
    expect(response.statusCode).toBe(424);
    expect(response.json().message).toContain(text);
  });

  it('refuses files that are no photos before asking the API', async () => {
    expect((await read('fuel', Buffer.from('%PDF-1.7'))).statusCode).toBe(400);
    expect((await read('fuel', Buffer.from('\xff\xd8\xff broken', 'latin1'))).statusCode).toBe(400);
    expect((await read('parts', await photo())).statusCode).toBe(400);
    expect(requests).toHaveLength(0);
  });

  it('is off without a key', async () => {
    expect((await ctx.app.inject('/api/receipts')).json()).toEqual({ enabled: true });
    const plain = await createTestContext();
    expect((await plain.app.inject('/api/receipts')).json()).toEqual({ enabled: false });
    const response = await plain.app.inject({ method: 'POST', url: '/api/receipts/fuel', ...multipartFile('a.jpg', 'image/jpeg', await photo()) });
    expect(response.statusCode).toBe(404);
    await plain.close();
  });
});
