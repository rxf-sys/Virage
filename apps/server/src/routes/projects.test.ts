import { todayIso } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context.js';
import { projectTotals } from './projects.js';

let ctx: TestContext;
let vehicleId: string;

beforeEach(async () => {
  ctx = await createTestContext();
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/vehicles',
    payload: { make: 'Volkswagen', model: 'Golf VII', variant: 'GTI', powerKw: 169, mileageKm: 90000, licensePlate: 'M-VG 245' },
  });
  vehicleId = res.json().id;
});

afterEach(async () => {
  await ctx.close();
});

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, ...(payload ? { payload } : {}) });

async function createProject(body: object = { title: 'Stage 1', budgetCents: 200_000 }) {
  const res = await inject('POST', `/api/vehicles/${vehicleId}/projects`, body);
  expect(res.statusCode).toBe(201);
  return res.json();
}

async function addPart(projectId: string, body: object) {
  const res = await inject('POST', `/api/projects/${projectId}/parts`, body);
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe('projectTotals', () => {
  it('ignores removed parts and counts ordered and installed as spent', () => {
    expect(
      projectTotals([
        { status: 'planned', priceCents: 1_000, quantity: 2 },
        { status: 'ordered', priceCents: 500, quantity: 1 },
        { status: 'installed', priceCents: null, quantity: 1 },
        { status: 'removed', priceCents: 9_999, quantity: 1 },
      ]),
    ).toEqual({ partCount: 3, totalCents: 2_500, spentCents: 500 });
  });
});

describe('projects API', () => {
  it('creates, lists and reads a project with parts and totals', async () => {
    const project = await createProject({ title: '  Stage 1 ', description: ' ', budgetCents: 200_000 });
    expect(project).toMatchObject({ title: 'Stage 1', description: null, status: 'planned', vehicleLabel: 'Volkswagen Golf VII GTI', vehiclePlate: 'M-VG 245' });
    await addPart(project.id, { name: 'Downpipe', brand: 'Milltek', category: 'exhaust', priceCents: 89_900, needsApproval: true });
    await addPart(project.id, { name: 'Zündkerzen', category: 'engine', priceCents: 1_250, quantity: 4, status: 'ordered' });

    const detail = (await inject('GET', `/api/projects/${project.id}`)).json();
    expect(detail.parts).toHaveLength(2);
    expect(detail).toMatchObject({ partCount: 2, totalCents: 94_900, spentCents: 5_000 });

    const all = (await inject('GET', '/api/projects')).json();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: project.id, partCount: 2 });
    expect((await inject('GET', `/api/vehicles/${vehicleId}/projects`)).json()).toHaveLength(1);
  });

  it('validates input and returns 404 for unknown ids', async () => {
    expect((await inject('POST', `/api/vehicles/${vehicleId}/projects`, { title: '   ' })).statusCode).toBe(400);
    expect((await inject('POST', `/api/vehicles/${vehicleId}/projects`, { title: 'X', status: 'nope' })).statusCode).toBe(400);
    expect((await inject('POST', '/api/vehicles/missing/projects', { title: 'X' })).statusCode).toBe(404);
    expect((await inject('GET', '/api/projects/missing')).statusCode).toBe(404);
    expect((await inject('PATCH', '/api/parts/missing', { name: 'X' })).statusCode).toBe(404);
    const project = await createProject();
    expect((await inject('POST', `/api/projects/${project.id}/parts`, { name: 'X', quantity: 0 })).statusCode).toBe(400);
    expect((await inject('POST', `/api/projects/${project.id}/parts`, { name: 'X', priceCents: 1.5 })).statusCode).toBe(400);
  });

  it('sets the install date when a part is installed without one', async () => {
    const project = await createProject();
    const part = await addPart(project.id, { name: 'Ladeluftkühler' });
    expect(part.installedAt).toBeNull();
    const installed = (await inject('PATCH', `/api/parts/${part.id}`, { status: 'installed' })).json();
    expect(installed.installedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const dated = await addPart(project.id, { name: 'Felgen', status: 'installed', installedAt: '2026-05-01' });
    expect(dated.installedAt).toBe('2026-05-01');
  });

  it('creates a version when a project is completed and compares it to the previous one', async () => {
    const base = (await inject('POST', `/api/vehicles/${vehicleId}/versions`, { label: 'Serie' })).json();
    expect(base.number).toBe(1);

    const project = await createProject();
    const downpipe = await addPart(project.id, { name: 'Downpipe', priceCents: 89_900 });
    await addPart(project.id, { name: 'Nur geplant', priceCents: 10_000 });
    await inject('PATCH', `/api/parts/${downpipe.id}`, { status: 'installed' });
    await inject('PATCH', `/api/vehicles/${vehicleId}`, { powerKw: 221 });

    const done = (await inject('PATCH', `/api/projects/${project.id}`, { status: 'done' })).json();
    expect(done.status).toBe('done');
    expect(done.completedAt).toEqual(expect.any(String));
    expect(done.createdVersion).toMatchObject({ number: 2, label: 'Stage 1', projectId: project.id });

    const list = (await inject('GET', `/api/vehicles/${vehicleId}/versions`)).json();
    expect(list.map((v: { number: number }) => v.number)).toEqual([2, 1]);
    expect(list[0]).toMatchObject({ partCount: 1, partsValueCents: 89_900, since: todayIso() });
    expect(list[0].snapshot).toBeUndefined();
    expect(list[1].since).toBeNull();

    const compare = (await inject('GET', `/api/vehicles/${vehicleId}/compare?from=${base.id}&to=${done.createdVersion.id}`)).json();
    expect(compare.from).toMatchObject({ number: 1, label: 'Serie' });
    expect(compare.diff.vehicle).toEqual({ powerKw: [169, 221] });
    expect(compare.diff.partsAdded.map((p: { name: string }) => p.name)).toEqual(['Downpipe']);
    expect(compare.diff.costDeltaCents).toBe(89_900);

    // Completing again does not create another version; reopening clears the completion date.
    const reopened = (await inject('PATCH', `/api/projects/${project.id}`, { status: 'active' })).json();
    expect(reopened.completedAt).toBeNull();
    expect(reopened.createdVersion).toBeNull();
  });

  it('compares a version with the current state by default', async () => {
    const base = (await inject('POST', `/api/vehicles/${vehicleId}/versions`, { label: 'Serie' })).json();
    await inject('PATCH', `/api/vehicles/${vehicleId}`, { mileageKm: 95000 });
    const compare = (await inject('GET', `/api/vehicles/${vehicleId}/compare?from=${base.id}`)).json();
    expect(compare.to).toMatchObject({ id: 'current', number: null });
    expect(compare.diff.vehicle).toEqual({ mileageKm: [90000, 95000] });
    expect((await inject('GET', `/api/vehicles/${vehicleId}/compare?from=missing`)).statusCode).toBe(404);
    expect((await inject('GET', `/api/vehicles/${vehicleId}/compare`)).statusCode).toBe(400);
  });

  it('records every change in the vehicle log, newest first', async () => {
    const project = await createProject();
    const part = await addPart(project.id, { name: 'Downpipe', priceCents: 89_900 });
    await inject('PATCH', `/api/parts/${part.id}`, { priceCents: 84_900 });
    await inject('PATCH', `/api/parts/${part.id}`, { priceCents: 84_900 });
    await inject('DELETE', `/api/parts/${part.id}`);

    const log = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json();
    expect(log.map((c: { entity: string; action: string }) => `${c.entity}:${c.action}`)).toEqual([
      'part:delete',
      'part:update',
      'part:create',
      'project:create',
      'vehicle:create',
    ]);
    expect(log[1]).toMatchObject({ label: 'Downpipe', diff: { priceCents: [89_900, 84_900] } });
    expect((await inject('GET', `/api/vehicles/${vehicleId}/changes?limit=2`)).json()).toHaveLength(2);
  });

  it('deletes projects with their parts and everything with the vehicle', async () => {
    const project = await createProject();
    const part = await addPart(project.id, { name: 'Downpipe' });
    expect((await inject('DELETE', `/api/projects/${project.id}`)).statusCode).toBe(204);
    expect((await inject('PATCH', `/api/parts/${part.id}`, { name: 'X' })).statusCode).toBe(404);

    const other = await createProject();
    await inject('POST', `/api/vehicles/${vehicleId}/versions`, { label: 'Serie' });
    expect((await inject('DELETE', `/api/vehicles/${vehicleId}`)).statusCode).toBe(204);
    expect((await inject('GET', `/api/projects/${other.id}`)).statusCode).toBe(404);
    const count = (table: string) => (ctx.db.sqlite.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;
    expect([count('projects'), count('parts'), count('versions'), count('changes')]).toEqual([0, 0, 0, 0]);
  });
});
