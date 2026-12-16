import { vi } from 'vitest';
import type { StoredFile, Vehicle } from '../lib/types';

export function makeVehicle(patch: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'v1',
    make: 'Volkswagen',
    model: 'Golf VII',
    variant: 'GTI Performance',
    vin: null,
    hsn: null,
    tsn: null,
    firstRegistration: '2017-03-14',
    engineCode: 'CHHA',
    gearbox: null,
    colorName: null,
    colorCode: null,
    powerKw: 169,
    weightKg: null,
    licensePlate: 'XX-VG 123',
    mileageKm: 98420,
    notes: null,
    coverFileId: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    ...patch,
  };
}

/** In-memory fake of the vehicle API, installed as global fetch. */
export function installMockApi(initial: Vehicle[] = [], files: StoredFile[] = []) {
  const vehicles = [...initial];
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });

    if (url === '/api/health') return json({ status: 'ok' });
    if (url === '/api/vehicles' && method === 'GET') return json(vehicles);
    if (url === '/api/vehicles' && method === 'POST') {
      const created = makeVehicle({ ...body, id: `v${vehicles.length + 1}` });
      vehicles.push(created);
      return json(created, 201);
    }
    const filesMatch = /^\/api\/vehicles\/([^/]+)\/files$/.exec(url);
    if (filesMatch && method === 'GET') return json(files.filter((f) => f.vehicleId === filesMatch[1]));
    const vehicleMatch = /^\/api\/vehicles\/([^/]+)$/.exec(url);
    if (vehicleMatch) {
      const found = vehicles.find((v) => v.id === vehicleMatch[1]);
      if (!found) return json({ error: 'Not Found', message: 'vehicle not found' }, 404);
      if (method === 'GET') return json(found);
    }
    return json({ error: 'Not Found', message: `unmocked ${method} ${url}` }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls, vehicles };
}
