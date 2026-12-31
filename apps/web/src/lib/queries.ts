import { queryOptions } from '@tanstack/react-query';
import { api } from './api';
import { ownSubscription, pushSupport } from './pushState';

async function loadDossier(id: string) {
  const [vehicle, parts, versions, service, fuel, files, value, faultScans] = await Promise.all([
    api.getVehicle(id),
    api.listVehicleParts(id),
    api.listVersions(id),
    api.listVehicleService(id),
    api.getFuelLog(id),
    api.listFiles(id),
    api.getValue(id),
    api.listFaultScans(id),
  ]);
  return { vehicle, parts, versions, service, fuel, files, value, faultScans };
}

export type Dossier = Awaited<ReturnType<typeof loadDossier>>;

/**
 * Everything the app reads, for `useQuery`. Components that need the same data share one request.
 * There is no need to reload after a change: `App` marks all data as outdated then.
 */
export const queries = {
  authStatus: () => queryOptions({ queryKey: ['auth'], queryFn: api.authStatus }),
  calendar: () => queryOptions({ queryKey: ['calendar'], queryFn: api.calendar }),
  backup: () => queryOptions({ queryKey: ['backup'], queryFn: api.backupStatus }),
  push: () => queryOptions({ queryKey: ['push'], queryFn: api.push }),
  /** What this browser itself knows about its notifications. */
  ownPush: () => queryOptions({ queryKey: ['own-push'], queryFn: async () => ({ support: await pushSupport(), endpoint: (await ownSubscription())?.endpoint ?? null }) }),
  passkeys: () => queryOptions({ queryKey: ['passkeys'], queryFn: api.listPasskeys }),

  vehicles: () => queryOptions({ queryKey: ['vehicles'], queryFn: api.listVehicles }),
  projects: () => queryOptions({ queryKey: ['projects'], queryFn: api.listProjects }),
  accessKeys: () => queryOptions({ queryKey: ['access-keys'], queryFn: api.listAccessKeys }),
  webhooks: () => queryOptions({ queryKey: ['webhooks'], queryFn: api.listWebhooks }),
  receipts: () => queryOptions({ queryKey: ['receipts'], queryFn: api.receiptStatus }),
  dashboards: () => queryOptions({ queryKey: ['dashboards'], queryFn: api.listDashboards }),
  customPids: () => queryOptions({ queryKey: ['custom-pids'], queryFn: api.listCustomPids }),
  shoppingList: () => queryOptions({ queryKey: ['shopping-list'], queryFn: api.shoppingList }),
  stock: () => queryOptions({ queryKey: ['stock'], queryFn: api.listStock }),
  project: (id: string) => queryOptions({ queryKey: ['projects', id], queryFn: () => api.getProject(id) }),
  reminders: () => queryOptions({ queryKey: ['reminders'], queryFn: api.listReminders }),
  expiringDocuments: () => queryOptions({ queryKey: ['expiring-documents'], queryFn: api.listExpiringDocuments }),
  service: (limit: number) => queryOptions({ queryKey: ['service', limit], queryFn: () => api.listService(limit) }),
  costs: () => queryOptions({ queryKey: ['costs'], queryFn: api.costs }),
  // Recordings hold thousands of values and do not change by themselves, so coming back to the page is no reason to reload one.
  log: (id: string) => queryOptions({ queryKey: ['logs', id], queryFn: () => api.getLog(id), refetchOnWindowFocus: false, gcTime: 5 * 60_000 }),

  vehicle: (id: string) => queryOptions({ queryKey: ['vehicles', id], queryFn: () => api.getVehicle(id) }),
  vehicleFiles: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'files'], queryFn: () => api.listFiles(id) }),
  vehicleParts: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'parts'], queryFn: () => api.listVehicleParts(id) }),
  vehicleProjects: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'projects'], queryFn: () => api.listVehicleProjects(id) }),
  vehicleVersions: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'versions'], queryFn: () => api.listVersions(id) }),
  comparison: (id: string, from: string, to: string) =>
    queryOptions({ queryKey: ['vehicles', id, 'compare', from, to], queryFn: () => api.compare(id, from, to) }),
  vehicleChanges: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'changes'], queryFn: () => api.listChanges(id) }),
  vehicleService: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'service'], queryFn: () => api.listVehicleService(id) }),
  vehicleReminders: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'reminders'], queryFn: () => api.listVehicleReminders(id) }),
  vehicleCosts: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'costs'], queryFn: () => api.vehicleCosts(id) }),
  vehicleTimeline: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'timeline'], queryFn: () => api.getTimeline(id) }),
  vehicleFixedCosts: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'fixed-costs'], queryFn: () => api.listFixedCosts(id) }),
  vehicleCodingScans: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'coding-scans'], queryFn: () => api.listCodingScans(id) }),
  vehicleLogs: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'logs'], queryFn: () => api.listLogs(id) }),
  vehiclePerformance: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'performance'], queryFn: () => api.vehiclePerformance(id) }),
  vehicleHotspots: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'hotspots'], queryFn: () => api.listHotspots(id) }),
  vehicleFaultScans: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'fault-scans'], queryFn: () => api.listFaultScans(id) }),
  vehicleWishlist: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'wishlist'], queryFn: () => api.getWishlist(id) }),
  vehicleValue: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'value'], queryFn: () => api.getValue(id) }),
  vehicleFuel: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'fuel'], queryFn: () => api.getFuelLog(id) }),
  dossier: (id: string) => queryOptions({ queryKey: ['vehicles', id, 'dossier'], queryFn: () => loadDossier(id) }),
};
