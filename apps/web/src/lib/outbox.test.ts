import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushOutbox, type OutboxEntry, submitEntry } from './outbox';

const fuel = { date: '2026-12-10', mileageKm: 11_400, volumeMl: 41_500, totalCents: 7_220 };
const waiting = () => JSON.parse(localStorage.getItem('virage.outbox') ?? '[]') as OutboxEntry[];

let respond: (body: { id?: string; mileageKm: number }) => Response;
const sent: { url: string; id?: string }[] = [];

beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sent.push({ url, id: body.id });
    return respond(body);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const noAnswer = () => {
  throw new TypeError('Failed to fetch');
};
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe('outbox', () => {
  it('sends at once with a connection', async () => {
    respond = () => answer(201);
    await submitEntry('v1', { kind: 'fuel', input: fuel });
    expect(sent).toHaveLength(1);
    expect(waiting()).toEqual([]);
  });

  it('repeats an entry with the same id until there is an answer', async () => {
    respond = noAnswer;
    await submitEntry('v1', { kind: 'fuel', input: fuel });
    respond = () => answer(502);
    await flushOutbox();
    expect(waiting()).toHaveLength(1);
    respond = () => answer(201);
    await Promise.all([flushOutbox(), flushOutbox()]);
    expect(sent).toHaveLength(3);
    expect(new Set(sent.map((s) => s.id)).size).toBe(1);
    expect(sent[0]!.id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(waiting()).toEqual([]);
  });

  it('keeps a refused entry with the reason and goes on with the others', async () => {
    respond = noAnswer;
    await submitEntry('gone', { kind: 'mileage', input: { mileageKm: 1 } });
    await submitEntry('v1', { kind: 'mileage', input: { mileageKm: 2 } });
    respond = ({ mileageKm }) => (mileageKm === 1 ? answer(404, { message: 'vehicle not found' }) : answer(200));
    await flushOutbox();
    expect(waiting()).toMatchObject([{ vehicleId: 'gone', error: 'vehicle not found' }]);
  });

  it('waits for the login', async () => {
    respond = noAnswer;
    await submitEntry('v1', { kind: 'mileage', input: { mileageKm: 1 } });
    respond = () => answer(401);
    await flushOutbox();
    expect(waiting()).toMatchObject([{ vehicleId: 'v1' }]);
    expect(waiting()[0]!.error).toBeUndefined();
  });

  it('leaves mistakes in a form to the form', async () => {
    respond = () => answer(400, { message: 'bad' });
    await expect(submitEntry('v1', { kind: 'fuel', input: fuel })).rejects.toThrow('bad');
    expect(waiting()).toEqual([]);
  });
});
