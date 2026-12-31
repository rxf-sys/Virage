import fs from 'node:fs';
import { addDays, type Reminder, type Timeline, todayIso } from '@virage/shared';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { changes } from '../db/schema.js';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
});
afterEach(() => ctx.close());

const inject = (method: 'GET' | 'POST', url: string, payload?: object) => ctx.app.inject({ method, url, payload });
const post = async (url: string, payload: object) => (await inject('POST', url, payload)).json<{ id: string }>();
const get = async <T>(url: string) => (await inject('GET', url)).json<T>();
const today = todayIso();
const daysAgo = (days: number) => addDays(today, -days);

/** A car that has driven 20 km a day: 50,000 km 400 days ago, 57,300 km 35 days ago. */
async function createDrivenCar(more: object = {}) {
  const { id } = await post('/api/vehicles', { make: 'VW', model: 'Golf', ...more });
  for (const [date, mileageKm] of [[daysAgo(400), 50_000], [daysAgo(35), 57_300]] as const) {
    await post(`/api/vehicles/${id}/fuel`, { date, mileageKm, volumeMl: 40_000, totalCents: 7_000 });
  }
  return id;
}

describe('timeline API', () => {
  it('puts what happened to a car on its odometer, oldest first', async () => {
    const id = await createDrivenCar({ purchaseDate: daysAgo(700), purchasePriceCents: 2_500_000 });
    const service = await post(`/api/vehicles/${id}/service`, { type: 'oil', title: 'Ölwechsel', date: daysAgo(100), costCents: 14_900, workshop: 'ATU' });
    const brakes = await post(`/api/vehicles/${id}/service`, { type: 'brakes', title: 'Beläge', date: daysAgo(200), mileageKm: 54_100 });
    const project = await post(`/api/vehicles/${id}/projects`, { title: 'Fahrwerk' });
    const part = { name: 'Gewindefahrwerk', brand: 'KW', partNumber: 'V3', priceCents: 10_000, quantity: 2 };
    const installed = await post(`/api/projects/${project.id}/parts`, { ...part, status: 'installed', installedAt: daysAgo(300) });
    await post(`/api/projects/${project.id}/parts`, { ...part, status: 'ordered' });

    const timeline = await get<Timeline>(`/api/vehicles/${id}/timeline`);
    expect(timeline.entries).toEqual([
      { kind: 'purchase', id: 'purchase', title: 'Kauf', detail: null, date: daysAgo(700), mileageKm: 44_000, estimated: true, costCents: 2_500_000, path: `/vehicles/${id}?tab=build` },
      { kind: 'part', id: installed.id, title: 'Gewindefahrwerk', detail: 'KW V3', date: daysAgo(300), mileageKm: 52_050, estimated: true, costCents: 20_000, path: `/projects/${project.id}` },
      { kind: 'service', id: brakes.id, title: 'Beläge', detail: null, date: daysAgo(200), mileageKm: 54_100, estimated: false, costCents: null, path: `/vehicles/${id}?tab=service` },
      { kind: 'service', id: service.id, title: 'Ölwechsel', detail: 'ATU', date: daysAgo(100), mileageKm: 56_039, estimated: true, costCents: 14_900, path: `/vehicles/${id}?tab=service` },
    ]);
    expect(timeline).toMatchObject({ readingDate: daysAgo(35), kmPerMonth: 609 });
  });

  it('knows what the odometer showed when a year began', async () => {
    const id = await createDrivenCar({ purchaseDate: daysAgo(700) });
    const { years } = await get<Timeline>(`/api/vehicles/${id}/timeline`);
    const first = Number(daysAgo(700).slice(0, 4)) + 1;
    expect(years.map(({ year }) => year)).toEqual(Array.from({ length: Number(today.slice(0, 4)) - first + 1 }, (_, i) => first + i));
    expect(years.every(({ mileageKm }, i) => mileageKm! > (years[i - 1]?.mileageKm ?? 44_000))).toBe(true);
  });

  it('contains measuring logs and coding scans', async () => {
    const { id } = await post('/api/vehicles', { make: 'VW', model: 'Golf' });
    const file = (name: string) => fs.readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url));
    const log = (await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${id}/logs`, ...multipartFile('Ladedruck.csv', 'text/csv', file('vcds-uds.csv')) })).json();
    const scan = (await ctx.app.inject({ method: 'POST', url: `/api/vehicles/${id}/coding-scans`, ...multipartFile('scan.txt', 'text/plain', file('autoscan-en.txt')) })).json();
    expect((await get<Timeline>(`/api/vehicles/${id}/timeline`)).entries).toEqual([
      { kind: 'measurement', id: scan.id, title: 'Auto-Scan', detail: null, date: '2026-06-06', mileageKm: 70_120, estimated: false, costCents: null, path: `/vehicles/${id}/codings/${scan.id}` },
      { kind: 'measurement', id: log.id, title: 'Ladedruck', detail: null, date: '2026-12-14', mileageKm: 70_120, estimated: true, costCents: null, path: `/logs/${log.id}` },
    ]);
  });

  it('counts a typed reading from its day, and one that came with an entry from the day of the entry', async () => {
    const id = await createDrivenCar();
    expect((await get<Timeline>(`/api/vehicles/${id}/timeline`)).readingDate).toBe(daysAgo(35));
    await post(`/api/vehicles/${id}/mileage`, { mileageKm: 58_000 });
    expect((await get<Timeline>(`/api/vehicles/${id}/timeline`)).readingDate).toBe(today);
    ctx.db.orm.update(changes).set({ createdAt: `${daysAgo(10)}T12:00:00.000Z` }).where(eq(changes.vehicleId, id)).run();
    expect((await get<Timeline>(`/api/vehicles/${id}/timeline`)).readingDate).toBe(daysAgo(10));
  });

  it('works without a single odometer reading', async () => {
    const { id } = await post('/api/vehicles', { make: 'VW', model: 'Golf' });
    expect(await get(`/api/vehicles/${id}/timeline`)).toEqual({ entries: [], years: [], readingDate: null, kmPerMonth: null });
    await post(`/api/vehicles/${id}/service`, { type: 'oil', title: 'Ölwechsel', date: `${today.slice(0, 4)}-01-01` });
    const timeline = await get<Timeline>(`/api/vehicles/${id}/timeline`);
    expect(timeline.entries).toMatchObject([{ mileageKm: null, estimated: true }]);
    expect(timeline).toMatchObject({ years: [], readingDate: null, kmPerMonth: null });
    expect((await inject('GET', '/api/vehicles/missing/timeline')).statusCode).toBe(404);
  });
});

describe('forecast of reminders', () => {
  it('tells when a mileage is likely reached, in the list of a car and of all', async () => {
    const id = await createDrivenCar();
    await post(`/api/vehicles/${id}/reminders`, { type: 'oil', title: 'Ölwechsel', dueKm: 59_300 });
    await post(`/api/vehicles/${id}/reminders`, { type: 'hu', title: 'HU', dueDate: '2099-01-01' });
    // 2,000 km more at 20 km a day, counted from the last reading.
    const expected = { Ölwechsel: addDays(daysAgo(35), 100), HU: null };
    for (const url of ['/api/reminders', `/api/vehicles/${id}/reminders`]) {
      const reminders = await get<Reminder[]>(url);
      expect(Object.fromEntries(reminders.map((reminder) => [reminder.title, reminder.expectedDate]))).toEqual(expected);
    }
  });
});
