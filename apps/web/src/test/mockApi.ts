import { vi } from 'vitest';
import type {
  CustomPid,
  Dashboard,
  Receipts,
  AccessKey,
  Webhook,
  AuthStatus,
  BackupStatus,
  CalendarFeed,
  Change,
  CodingScan,
  Comparison,
  ExpiringDocument,
  FaultScan,
  FixedCost,
  FuelLog,
  GarageCosts,
  Hotspot,
  LogDetail,
  Part,
  Passkey,
  ProjectDetail,
  PushStatus,
  Reminder,
  ServiceEntry,
  ShoppingItem,
  Spending,
  StockItem,
  StoredFile,
  Timeline,
  TimelineEntry,
  Vehicle,
  VehicleCosts,
  VehicleValue,
  VersionSummary,
  Wishlist,
} from '../lib/types';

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
    bodyType: null,
    lengthMm: null,
    fuelType: null,
    displacementCcm: null,
    co2GPerKm: null,
    licensePlate: 'XX-VG 123',
    mileageKm: 98420,
    notes: null,
    coverFileId: null,
    sideViewFileId: null,
    wishlistBudgetCents: null,
    purchasePriceCents: null,
    purchaseDate: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    ...patch,
  };
}

export function makeProject(patch: Partial<ProjectDetail> = {}): ProjectDetail {
  return {
    id: 'p1',
    vehicleId: 'v1',
    title: 'Stage 1',
    description: null,
    status: 'active',
    budgetCents: 150_000,
    completedAt: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    vehicleLabel: 'Volkswagen Golf VII GTI Performance',
    vehiclePlate: 'XX-VG 123',
    partCount: 0,
    totalCents: 0,
    spentCents: 0,
    parts: [],
    ...patch,
  };
}

export function makeVersion(patch: Partial<VersionSummary> = {}): VersionSummary {
  return {
    id: 'ver1',
    vehicleId: 'v1',
    number: 1,
    label: 'Serie',
    note: null,
    projectId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    since: null,
    partCount: 0,
    partsValueCents: 0,
    ...patch,
  };
}

export function makeReminder(patch: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    vehicleId: 'v1',
    vehicleLabel: 'Volkswagen Golf VII GTI Performance',
    vehiclePlate: 'XX-VG 123',
    type: 'oil',
    title: 'Ölwechsel',
    intervalMonths: 12,
    intervalKm: 15000,
    lastDoneDate: '2025-11-01',
    lastDoneKm: 84000,
    dueDate: null,
    dueKm: null,
    notes: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    due: { nextDate: '2026-11-01', nextKm: 99000, daysLeft: -45, kmLeft: 580, status: 'overdue' },
    expectedDate: null,
    ...patch,
  };
}

export function makeHotspot(patch: Partial<Hotspot> = {}): Hotspot {
  return {
    id: 'h1',
    vehicleId: 'v1',
    label: 'Bremse vorne',
    note: null,
    position: [1.3, 0.4, 0.8],
    part: null,
    createdAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T08:00:00.000Z',
    ...patch,
  };
}

export function makePart(patch: Partial<Part> = {}): Part {
  return {
    id: 'part1',
    projectId: 'p1',
    vehicleId: 'v1',
    name: 'Gewindefahrwerk',
    brand: null,
    partNumber: null,
    category: 'chassis',
    status: 'installed',
    priceCents: null,
    quantity: 1,
    needsApproval: false,
    installedAt: null,
    installedMileageKm: null,
    notes: null,
    createdAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T08:00:00.000Z',
    ...patch,
  };
}

export function makeLog(patch: Partial<LogDetail> = {}): LogDetail {
  return {
    id: 'l1',
    vehicleId: 'v1',
    versionId: null,
    title: 'Vollgas 3. Gang',
    notes: null,
    format: 'vcds',
    recordedAt: '2026-12-14T10:05:33',
    source: null,
    originalName: 'LOG-01.CSV',
    sizeBytes: 1200,
    durationS: 1.5,
    sampleCount: 4,
    channels: [
      { id: 'c0', name: 'Engine speed', unit: '/min', group: null, min: 850, max: 5200, avg: 3337.5, count: 4 },
      { id: 'c1', name: 'Boost pressure actual', unit: 'hPa', group: null, min: 1013, max: 2400, avg: 1840.75, count: 4 },
    ],
    markers: [],
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    fileUrl: '/api/logs/l1/file',
    series: {
      c0: [
        [0, 0.5, 1, 1.5],
        [850, 2500, 4800, 5200],
      ],
      c1: [
        [0, 0.5, 1, 1.5],
        [1013, 1600, 2350, 2400],
      ],
    },
    performance: [],
    ...patch,
  };
}

const NO_COSTS: Spending = { serviceCents: 0, partsCents: 0, fixedCents: 0, fuelCents: 0, totalCents: 0 };

/** The twelve months up to the last one, as the server sends them, some of them with costs. */
export const makeMonths = (last: string, costs: Record<string, Partial<Spending>> = {}): GarageCosts['byMonth'] =>
  Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5)) - 12 + i)).toISOString().slice(0, 7);
    return { month, ...NO_COSTS, ...costs[month] };
  });

export const EMPTY_COSTS: VehicleCosts & GarageCosts = {
  totalServiceCents: 0, totalPartsCents: 0, totalFixedCents: 0, totalFuelCents: 0, totalCents: 0,
  byYear: [], byMonth: makeMonths('2026-12'), lastTwelveMonths: NO_COSTS, twelveMonthsBefore: NO_COSTS, byServiceType: [], running: null, byVehicle: [],
};

export function makeEntry(patch: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    id: 't1',
    kind: 'service',
    title: 'Inspektion',
    detail: null,
    date: '2026-03-02',
    mileageKm: 90_000,
    estimated: false,
    costCents: null,
    path: '/vehicles/v1?tab=service',
    ...patch,
  };
}

export const EMPTY_TIMELINE: Timeline = { entries: [], years: [], readingDate: null, kmPerMonth: null };

export interface MockData {
  auth?: AuthStatus;
  passkeys?: Passkey[];
  calendar?: CalendarFeed;
  push?: PushStatus;
  backup?: BackupStatus;
  logs?: LogDetail[];
  reminders?: Reminder[];
  service?: ServiceEntry[];
  costs?: VehicleCosts & GarageCosts;
  timeline?: Timeline;
  fixedCosts?: FixedCost[];
  codingScans?: CodingScan[];
  files?: StoredFile[];
  projects?: ProjectDetail[];
  versions?: VersionSummary[];
  changes?: Change[];
  comparison?: Comparison;
  hotspots?: Hotspot[];
  parts?: Part[];
  fuel?: FuelLog;
  expiring?: ExpiringDocument[];
  faultScans?: FaultScan[];
  wishlist?: Wishlist;
  shoppingList?: ShoppingItem[];
  stock?: StockItem[];
  /** What the server reads on a photo, or the message it fails with. Left out, it has no key for that. */
  receipts?: Receipts | string;
  dashboards?: Dashboard[];
  customPids?: CustomPid[];
  webhooks?: Webhook[];
  value?: VehicleValue;
}

/** In-memory fake of the API, installed as global fetch. */
export function installMockApi(initial: Vehicle[] = [], data: MockData = {}) {
  const vehicles = [...initial];
  const { files = [], versions = [], changes = [], comparison } = data;
  const projects = [...(data.projects ?? [])];
  const reminders = data.reminders ?? [];
  const service = [...(data.service ?? [])];
  const costs = data.costs ?? EMPTY_COSTS;
  const fixedCosts = [...(data.fixedCosts ?? [])];
  const logs = [...(data.logs ?? [])];
  const hotspots = [...(data.hotspots ?? [])];
  const vehicleParts = data.parts ?? [];
  const faultScans: FaultScan[] = [...(data.faultScans ?? [])];
  const fuel: FuelLog = data.fuel ?? {
    entries: [],
    stats: {
      entryCount: 0,
      totalVolumeMl: 0,
      totalCents: 0,
      distanceKm: 0,
      avgLitresPer100Km: null,
      centsPerKm: null,
      avgCentsPerLitre: null,
      intervals: [],
    },
  };
  let calendar = data.calendar ?? { path: null };
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  const stock = [...(data.stock ?? [])];
  const accessKeys: AccessKey[] = [];
  const network = { down: false };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    if (network.down) throw new TypeError('Failed to fetch');
    calls.push({ method, url, body });

    if (url === '/api/auth') return json(data.auth ?? { required: false });
    if (url === '/api/auth/passkeys') return json(data.passkeys ?? []);
    if (url === '/api/calendar') {
      if (method !== 'GET') calendar = { path: method === 'POST' ? '/api/calendar/secret/virage.ics' : null };
      return method === 'DELETE' ? new Response(null, { status: 204 }) : json(calendar);
    }
    if (url === '/api/receipts') return json({ enabled: data.receipts !== undefined });
    const receiptMatch = /^\/api\/receipts\/(fuel|service)$/.exec(url);
    if (receiptMatch && data.receipts) {
      if (typeof data.receipts === 'string') return json({ message: data.receipts }, 424);
      return json(data.receipts[receiptMatch[1] as keyof Receipts]);
    }
    if (url === '/api/dashboards') return method === 'GET' ? json(data.dashboards ?? []) : json({ id: 'd9', createdAt: '', updatedAt: '', ...body }, 201);
    if (url === '/api/custom-pids') return json(data.customPids ?? []);
    if (url === '/api/webhooks') return json(data.webhooks ?? []);
    if (url === '/api/access-keys') {
      if (method === 'GET') return json(accessKeys);
      const key = { id: 'k1', name: body.name, createdAt: '2026-12-01T10:00:00.000Z', lastUsedAt: null };
      accessKeys.push(key);
      return json({ ...key, secret: 'virage_secret' }, 201);
    }
    if (url === '/api/shopping-list') return json(data.shoppingList ?? []);
    if (url === '/api/stock' && method === 'GET') return json(stock);
    const stockMove = /^\/api\/stock\/([^/]+)\/move$/.exec(url);
    if (stockMove) {
      const item = stock.find((s) => s.id === stockMove[1])!;
      item.amountMilli += body.changeMilli;
      return json(item);
    }
    if (url === '/api/backup/status') return json(data.backup ?? { daily: null, copy: null });
    if (url === '/api/push') return json(data.push ?? { publicKey: 'AAAA', devices: [] });
    if (url === '/api/health') return json({ status: 'ok' });
    if (url === '/api/vehicles' && method === 'GET') return json(vehicles);
    if (url === '/api/vehicles' && method === 'POST') {
      const created = makeVehicle({ ...body, id: `v${vehicles.length + 1}` });
      vehicles.push(created);
      return json(created, 201);
    }
    if (url === '/api/projects' && method === 'GET') return json(projects);
    if (url === '/api/reminders') return json(reminders);
    if (url.startsWith('/api/service?')) return json(service);
    if (url === '/api/costs') return json(costs);
    if (url === '/api/documents/expiring') return json(data.expiring ?? []);
    const fileMatch = /^\/api\/files\/([^/]+)$/.exec(url);
    if (fileMatch && method === 'PATCH') {
      const index = files.findIndex((f) => f.id === fileMatch[1]);
      if (index < 0) return json({ error: 'Not Found', message: 'file not found' }, 404);
      files[index] = { ...(files[index] as StoredFile), ...body };
      return json(files[index]);
    }
    const wishMatch = /^\/api\/vehicles\/([^/]+)\/wishlist$/.exec(url);
    if (wishMatch && method === 'GET') return json(data.wishlist ?? { items: [], budgetCents: null, totalCents: 0, unpricedCount: 0 });
    if (wishMatch && method === 'POST') return json({ ...body, id: 'w-new', vehicleId: wishMatch[1] }, 201);
    const valueMatch = /^\/api\/vehicles\/([^/]+)\/value$/.exec(url);
    if (valueMatch) {
      return json(
        data.value ?? {
          purchasePriceCents: null,
          purchaseDate: null,
          invested: { purchaseCents: 0, partsCents: 0, serviceCents: 0, totalCents: 0 },
          investedByDay: [],
          estimates: [],
        },
      );
    }
    const estimateMatch = /^\/api\/vehicles\/([^/]+)\/value-estimates$/.exec(url);
    if (estimateMatch) return json({ ...body, id: 'e-new', vehicleId: estimateMatch[1], investedCents: 0 }, 201);
    const moveMatch = /^\/api\/wishlist\/([^/]+)\/move$/.exec(url);
    if (moveMatch) return json(makePart({ id: 'part-moved', projectId: body.projectId }), 201);
    const perfMatch = /^\/api\/vehicles\/([^/]+)\/performance$/.exec(url);
    if (perfMatch) {
      return json(
        logs
          .filter((l) => l.vehicleId === perfMatch[1] && l.performance.length > 0)
          .map((l) => ({ logId: l.id, title: l.title, versionId: l.versionId, recordedAt: l.recordedAt ?? l.createdAt, runs: l.performance })),
      );
    }
    const hotspotsMatch = /^\/api\/vehicles\/([^/]+)\/hotspots$/.exec(url);
    if (hotspotsMatch && method === 'GET') return json(hotspots.filter((h) => h.vehicleId === hotspotsMatch[1]));
    if (hotspotsMatch && method === 'POST') {
      const part = vehicleParts.find((p) => p.id === body.partId);
      const created = makeHotspot({
        id: `h${hotspots.length + 1}`,
        vehicleId: hotspotsMatch[1],
        label: body.label,
        note: body.note,
        position: [body.x, body.y, body.z],
        part: part ? { id: part.id, name: part.name, status: part.status, projectId: part.projectId } : null,
      });
      hotspots.push(created);
      return json(created, 201);
    }
    const hotspotMatch = /^\/api\/hotspots\/([^/]+)$/.exec(url);
    if (hotspotMatch) {
      const index = hotspots.findIndex((h) => h.id === hotspotMatch[1]);
      if (index < 0) return json({ error: 'Not Found', message: 'hotspot not found' }, 404);
      if (method === 'DELETE') {
        hotspots.splice(index, 1);
        return new Response(null, { status: 204 });
      }
      if (method === 'PATCH') {
        const current = hotspots[index] as Hotspot;
        const part = body.partId === undefined ? current.part : (vehicleParts.find((p) => p.id === body.partId) ?? null);
        hotspots[index] = { ...current, label: body.label ?? current.label, note: body.note ?? null, part };
        return json(hotspots[index]);
      }
    }
    const vehiclePartsMatch = /^\/api\/vehicles\/([^/]+)\/parts$/.exec(url);
    if (vehiclePartsMatch && method === 'GET') return json(vehicleParts.filter((p) => p.vehicleId === vehiclePartsMatch[1]));
    const sub = /^\/api\/vehicles\/([^/]+)\/(projects|versions|changes|compare|reminders|service|costs|timeline|fixed-costs|logs|fuel|fault-scans|coding-scans)/.exec(url);
    if (sub && method === 'POST' && sub[2] === 'service') {
      const created = { ...body, id: `s${service.length + 1}`, vehicleId: sub[1] };
      service.push(created);
      return json(created, 201);
    }
    if (sub && method === 'POST' && sub[2] === 'fault-scans') {
      const created = { ...body, id: `fs${faultScans.length + 1}`, vehicleId: sub[1], createdAt: '2026-12-16T12:00:00.000Z' };
      faultScans.unshift(created);
      return json(created, 201);
    }
    if (sub && method === 'POST' && sub[2] === 'fixed-costs') {
      const created = { ...body, id: `c${fixedCosts.length + 1}`, vehicleId: sub[1] };
      fixedCosts.push(created);
      return json(created, 201);
    }
    const mileage = /^\/api\/vehicles\/([^/]+)\/mileage$/.exec(url);
    if (mileage) {
      const vehicle = vehicles.find((v) => v.id === mileage[1])!;
      vehicle.mileageKm = Math.max(vehicle.mileageKm ?? 0, body.mileageKm);
      return json(vehicle);
    }
    if (sub && method === 'POST' && sub[2] === 'fuel') {
      const created = { ...body, id: `f${fuel.entries.length + 1}`, vehicleId: sub[1] };
      fuel.entries.unshift(created);
      return json(created, 201);
    }
    if (sub && method === 'POST' && url.endsWith('/logs/recorded')) {
      const created = makeLog({ id: 'rec1', vehicleId: sub[1], title: body.title, format: 'obd' });
      logs.push(created);
      return json(created, 201);
    }
    if (sub && method === 'GET') {
      const [, vehicleId, kind] = sub;
      if (kind === 'reminders') return json(reminders.filter((r) => r.vehicleId === vehicleId));
      if (kind === 'service') return json(service.filter((e) => e.vehicleId === vehicleId));
      if (kind === 'costs') return json(costs);
      if (kind === 'timeline') return json(data.timeline ?? EMPTY_TIMELINE);
      if (kind === 'coding-scans') return json(data.codingScans ?? []);
      if (kind === 'fixed-costs') return json(fixedCosts);
      if (kind === 'fuel') return json(fuel);
      if (kind === 'logs') return json(logs.filter((l) => l.vehicleId === vehicleId).map((l) => ({ ...l, series: undefined, performance: undefined })));
      if (kind === 'fault-scans') return json(faultScans.filter((f) => f.vehicleId === vehicleId));
      if (kind === 'logs') return json(logs.filter((l) => l.vehicleId === vehicleId).map((l) => ({ ...l, series: undefined })));
      if (kind === 'projects') return json(projects.filter((p) => p.vehicleId === vehicleId));
      if (kind === 'versions') return json(versions.filter((v) => v.vehicleId === vehicleId));
      if (kind === 'changes') return json(changes.filter((c) => c.vehicleId === vehicleId));
      if (comparison) return json(comparison);
    }
    if (sub && method === 'POST' && sub[2] === 'projects') {
      const created = makeProject({ ...body, id: `p${projects.length + 1}`, vehicleId: sub[1] });
      projects.push(created);
      return json(created, 201);
    }
    const logMatch = /^\/api\/logs\/([^/]+)$/.exec(url);
    if (logMatch && method === 'GET') {
      const found = logs.find((l) => l.id === logMatch[1]);
      return found ? json(found) : json({ error: 'Not Found', message: 'log not found' }, 404);
    }
    const projectMatch = /^\/api\/projects\/([^/]+)$/.exec(url);
    if (projectMatch) {
      const index = projects.findIndex((p) => p.id === projectMatch[1]);
      const found = projects[index];
      if (!found) return json({ error: 'Not Found', message: 'project not found' }, 404);
      if (method === 'GET') return json(found);
      if (method === 'PATCH') {
        const completing = body.status === 'done' && found.status !== 'done';
        const updated = { ...found, ...body };
        projects[index] = updated;
        return json({ ...updated, createdVersion: completing ? makeVersion({ id: 'ver2', number: 2, label: updated.title }) : null });
      }
    }
    const partsMatch = /^\/api\/projects\/([^/]+)\/parts$/.exec(url);
    if (partsMatch && method === 'POST') return json({ ...body, id: 'part-new', projectId: partsMatch[1] }, 201);
    const filesMatch = /^\/api\/vehicles\/([^/]+)\/files$/.exec(url);
    if (filesMatch && method === 'GET') return json(files.filter((f) => f.vehicleId === filesMatch[1]));
    if (filesMatch && method === 'POST') {
      const file = (init!.body as FormData).get('file') as File;
      const id = `file${files.length + 1}`;
      const kind = file.name.endsWith('.glb') ? 'model' : 'document';
      files.push({ id, vehicleId: filesMatch[1]!, kind, category: null, originalName: file.name, mimeType: file.type, sizeBytes: file.size, expiresOn: null, due: null, createdAt: '', url: `/api/files/${id}` });
      return json(files.at(-1), 201);
    }
    const vehicleMatch = /^\/api\/vehicles\/([^/]+)$/.exec(url);
    if (vehicleMatch) {
      const found = vehicles.find((v) => v.id === vehicleMatch[1]);
      if (!found) return json({ error: 'Not Found', message: 'vehicle not found' }, 404);
      if (method === 'GET') return json(found);
      if (method === 'PATCH') {
        Object.assign(found, body);
        return json(found);
      }
    }
    return json({ error: 'Not Found', message: `unmocked ${method} ${url}` }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls, vehicles, network };
}
