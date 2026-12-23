import fs from 'node:fs';
import type { Change, CodingScan } from '@virage/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, multipartFile, type TestContext } from '../test/context.js';

let ctx: TestContext;
let vehicleId: string;
let versionId: string;

const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => ctx.app.inject({ method, url, payload });
const file = (name: string) => fs.readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url));
const upload = (name: string, content: Buffer, query = '') =>
  ctx.app.inject({ method: 'POST', url: `/api/vehicles/${vehicleId}/coding-scans${query}`, ...multipartFile(name, 'text/plain', content) });
const list = async () => (await inject('GET', `/api/vehicles/${vehicleId}/coding-scans`)).json<CodingScan[]>();

beforeEach(async () => {
  ctx = await createTestContext();
  vehicleId = (await inject('POST', '/api/vehicles', { make: 'Volkswagen', model: 'Golf VII' })).json<{ id: string }>().id;
  versionId = (await inject('POST', `/api/vehicles/${vehicleId}/versions`, { label: 'Serie' })).json<{ id: string }>().id;
});
afterEach(() => ctx.close());

describe('coding scans API', () => {
  it('lists scans by the date in the file, newest first, and keeps the original', async () => {
    expect((await upload('new.txt', file('autoscan-de.txt'))).statusCode).toBe(201);
    const old = await upload('old.txt', file('autoscan-en.txt'), `?versionId=${versionId}`);
    expect(old.json<CodingScan>()).toMatchObject({ scannedAt: '2026-06-06T10:12:33', mileageKm: 70_120, versionId, originalName: 'old.txt' });
    expect(old.json()).not.toHaveProperty('text');
    expect((await list()).map((s) => s.originalName)).toEqual(['new.txt', 'old.txt']);

    const download = await inject('GET', `/api/coding-scans/${old.json<CodingScan>().id}/file`);
    expect(download.headers['content-disposition']).toBe('attachment; filename="old.txt"');
    expect(download.body).toBe(file('autoscan-en.txt').toString());
  });

  it('reads files in the Windows code page', async () => {
    const text = file('autoscan-de.txt').toString().replace('15,Dezember', '15,März');
    expect((await upload('scan.txt', Buffer.from(text, 'latin1'))).json<CodingScan>().scannedAt).toBe('2026-03-15T17:54:25');
  });

  it('links a scan to a version, deletes it and writes the history', async () => {
    const { id } = (await upload('scan.txt', file('autoscan-en.txt'))).json<CodingScan>();
    expect((await inject('PATCH', `/api/coding-scans/${id}`, { versionId: 'unknown' })).statusCode).toBe(400);
    expect((await inject('PATCH', `/api/coding-scans/${id}`, { versionId })).json<CodingScan>().versionId).toBe(versionId);
    expect((await inject('DELETE', `/api/coding-scans/${id}`)).statusCode).toBe(204);
    expect((await inject('DELETE', `/api/coding-scans/${id}`)).statusCode).toBe(404);
    expect(await list()).toEqual([]);

    const changes = (await inject('GET', `/api/vehicles/${vehicleId}/changes`)).json<Change[]>().filter((c) => c.entity === 'coding');
    expect(changes.map((c) => c.action).sort()).toEqual(['create', 'delete', 'update']);
    expect(changes[0]!.label).toBe('Auto-Scan vom 06.06.2026');
  });

  it('refuses other files and versions of other vehicles', async () => {
    const other = await upload('log.csv', file('vcds-uds.csv'));
    expect(other.statusCode).toBe(422);
    expect(other.json<{ message: string }>().message).toMatch(/keine Steuergeräte/);
    expect((await upload('scan.txt', file('autoscan-en.txt'), '?versionId=unknown')).statusCode).toBe(400);
  });
});
