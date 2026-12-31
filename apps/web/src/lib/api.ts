import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser';
import type {
  AccessKey,
  AccessKeyCreate,
  AuthStatus,
  BackupStatus,
  CalendarFeed,
  Change,
  CodingScan,
  Comparison,
  CreatedAccessKey,
  CustomPid,
  CustomPidInput,
  Dashboard,
  DashboardInput,
  DocumentCategory,
  DocumentUpdate,
  EstimateCreate,
  ExpiringDocument,
  FaultScan,
  FaultScanCreate,
  FixedCost,
  FixedCostCreate,
  FixedCostUpdate,
  FuelCreate,
  ImageWidth,
  ReceiptKind,
  Receipts,
  ReceiptStatus,
  FuelEntry,
  FuelLog,
  GarageCosts,
  Hotspot,
  HotspotCreate,
  HotspotUpdate,
  LogDetail,
  LogPerformance,
  LogSummary,
  LogUpdate,
  MileageReading,
  Part,
  PartCreate,
  PartUpdate,
  Passkey,
  ProjectCreate,
  ProjectDetail,
  ProjectSummary,
  ProjectUpdate,
  PushDevice,
  PushDeviceCreate,
  PushStatus,
  RecordingCreate,
  Reminder,
  ReminderCreate,
  ServiceCreate,
  ServiceEntry,
  ShoppingItem,
  StockCreate,
  StockItem,
  StockMove,
  StockUpdate,
  StoredFile,
  Timeline,
  UpdatedProject,
  ValueEstimate,
  Vehicle,
  VehicleCosts,
  VehicleCreate,
  VehicleUpdate,
  VehicleValue,
  VersionCreate,
  VersionSummary,
  Webhook,
  WebhookCreate,
  WishCreate,
  WishItem,
  Wishlist,
  WishUpdate,
} from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Fired on `window` when the server wants a login, e.g. because the session ended. */
export const LOGIN_REQUIRED_EVENT = 'virage:login-required';

/** Fired on `window` after every request that may have changed data on the server. */
export const DATA_CHANGED_EVENT = 'virage:data-changed';

/** The server gave no answer. Whether it got the request is not known. */
export class ConnectionError extends Error {
  constructor(options?: ErrorOptions) {
    super('Keine Verbindung zum Server.', options);
    this.name = 'ConnectionError';
  }
}

/** Fired on `window` when a request got no answer. */
export const CONNECTION_FAILED_EVENT = 'virage:connection-failed';

/** A proxy in front of the server answers with these when the server itself does not. */
const NO_ANSWER = [502, 504];

function connectionFailed(options?: ErrorOptions) {
  window.dispatchEvent(new Event(CONNECTION_FAILED_EVENT));
  return new ConnectionError(options);
}

/** A successful response, or an error with what the server said. */
async function send(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init).catch((error: unknown) => {
    throw connectionFailed({ cause: error });
  });
  if (NO_ANSWER.includes(res.status)) throw connectionFailed();
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event(LOGIN_REQUIRED_EVENT));
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // Body was not JSON; keep the status text.
    }
    throw new ApiError(res.status, message);
  }
  return res;
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await send(url, init);
  const body = (res.status === 204 ? undefined : await res.json()) as T;
  if (init.method) window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
  return body;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** For entries that can wait on the device, so nobody has to watch a request that goes nowhere. */
const soon = (init: RequestInit): RequestInit => ({ ...init, signal: AbortSignal.timeout(8000) });

export const api = {
  authStatus: () => request<AuthStatus>('/api/auth'),
  loginOptions: () => request<PublicKeyCredentialRequestOptionsJSON>('/api/auth/login/options', { method: 'POST' }),
  login: (response: AuthenticationResponseJSON) => request<void>('/api/auth/login', json('POST', response)),
  loginWithCode: (code: string) => request<void>('/api/auth/code', json('POST', { code })),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  calendar: () => request<CalendarFeed>('/api/calendar'),
  createCalendar: () => request<CalendarFeed>('/api/calendar', { method: 'POST' }),
  deleteCalendar: () => request<void>('/api/calendar', { method: 'DELETE' }),
  backupStatus: () => request<BackupStatus>('/api/backup/status'),
  push: () => request<PushStatus>('/api/push'),
  addPushDevice: (device: PushDeviceCreate) => request<PushDevice>('/api/push/devices', json('POST', device)),
  testPushDevice: (id: string) => request<void>(`/api/push/devices/${encodeURIComponent(id)}/test`, { method: 'POST' }),
  deletePushDevice: (id: string) => request<void>(`/api/push/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listPasskeys: () => request<Passkey[]>('/api/auth/passkeys'),
  passkeyOptions: () => request<PublicKeyCredentialCreationOptionsJSON>('/api/auth/passkeys/options', { method: 'POST' }),
  addPasskey: (name: string, response: RegistrationResponseJSON) => request<Passkey>('/api/auth/passkeys', json('POST', { name, response })),
  deletePasskey: (id: string) => request<void>(`/api/auth/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listVehicles: () => request<Vehicle[]>('/api/vehicles'),
  getVehicle: (id: string) => request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}`),
  createVehicle: (input: VehicleCreate) => request<Vehicle>('/api/vehicles', json('POST', input)),
  updateVehicle: (id: string, input: VehicleUpdate) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteVehicle: (id: string) => request<void>(`/api/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setCover: (id: string, fileId: string | null) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(id)}/cover`, json('PUT', { fileId })),
  listFiles: (vehicleId: string) => request<StoredFile[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/files`),
  uploadFile: (vehicleId: string, file: File, category?: DocumentCategory) => {
    const body = new FormData();
    body.append('file', file);
    const query = category ? `?category=${category}` : '';
    return request<StoredFile>(`/api/vehicles/${encodeURIComponent(vehicleId)}/files${query}`, { method: 'POST', body });
  },
  /** A photo in one of the smaller sizes; the original if the server cannot make it smaller. */
  getPhoto: async (id: string, width: ImageWidth) => (await send(`${fileUrl(id)}?w=${width}`, {})).blob(),
  /** Uploads an image as the vehicle's 2D side view, replacing the previous one. */
  uploadSideView: (vehicleId: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return request<StoredFile>(`/api/vehicles/${encodeURIComponent(vehicleId)}/files?kind=sideview`, { method: 'POST', body });
  },
  updateDocument: (id: string, input: DocumentUpdate) => request<StoredFile>(`/api/files/${encodeURIComponent(id)}`, json('PATCH', input)),
  listExpiringDocuments: () => request<ExpiringDocument[]>('/api/documents/expiring'),
  deleteFile: (id: string) => request<void>(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listAccessKeys: () => request<AccessKey[]>('/api/access-keys'),
  createAccessKey: (input: AccessKeyCreate) => request<CreatedAccessKey>('/api/access-keys', json('POST', input)),
  deleteAccessKey: (id: string) => request<void>(`/api/access-keys/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listWebhooks: () => request<Webhook[]>('/api/webhooks'),
  createWebhook: (input: WebhookCreate) => request<Webhook>('/api/webhooks', json('POST', input)),
  testWebhook: (id: string) => request<void>(`/api/webhooks/${encodeURIComponent(id)}/test`, { method: 'POST' }),
  deleteWebhook: (id: string) => request<void>(`/api/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  receiptStatus: () => request<ReceiptStatus>('/api/receipts'),
  readReceipt: <K extends ReceiptKind>(kind: K, photo: File) => {
    const body = new FormData();
    body.append('file', photo);
    return request<Receipts[K]>(`/api/receipts/${kind}`, { method: 'POST', body });
  },
  listDashboards: () => request<Dashboard[]>('/api/dashboards'),
  createDashboard: (input: DashboardInput) => request<Dashboard>('/api/dashboards', json('POST', input)),
  updateDashboard: (id: string, input: DashboardInput) => request<Dashboard>(`/api/dashboards/${encodeURIComponent(id)}`, json('PUT', input)),
  deleteDashboard: (id: string) => request<void>(`/api/dashboards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listCustomPids: () => request<CustomPid[]>('/api/custom-pids'),
  createCustomPid: (input: CustomPidInput) => request<CustomPid>('/api/custom-pids', json('POST', input)),
  updateCustomPid: (id: string, input: CustomPidInput) => request<CustomPid>(`/api/custom-pids/${encodeURIComponent(id)}`, json('PUT', input)),
  deleteCustomPid: (id: string) => request<void>(`/api/custom-pids/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  shoppingList: () => request<ShoppingItem[]>('/api/shopping-list'),
  listStock: () => request<StockItem[]>('/api/stock'),
  createStock: (input: StockCreate) => request<StockItem>('/api/stock', json('POST', input)),
  updateStock: (id: string, input: StockUpdate) => request<StockItem>(`/api/stock/${encodeURIComponent(id)}`, json('PATCH', input)),
  moveStock: (id: string, input: StockMove) => request<StockItem>(`/api/stock/${encodeURIComponent(id)}/move`, json('POST', input)),
  deleteStock: (id: string) => request<void>(`/api/stock/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listProjects: () => request<ProjectSummary[]>('/api/projects'),
  listVehicleParts: (vehicleId: string) => request<Part[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/parts`),
  listVehicleProjects: (vehicleId: string) =>
    request<ProjectSummary[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/projects`),
  createProject: (vehicleId: string, input: ProjectCreate) =>
    request<ProjectDetail>(`/api/vehicles/${encodeURIComponent(vehicleId)}/projects`, json('POST', input)),
  getProject: (id: string) => request<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`),
  updateProject: (id: string, input: ProjectUpdate) =>
    request<UpdatedProject>(`/api/projects/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteProject: (id: string) => request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createPart: (projectId: string, input: PartCreate) =>
    request<Part>(`/api/projects/${encodeURIComponent(projectId)}/parts`, json('POST', input)),
  updatePart: (id: string, input: PartUpdate) => request<Part>(`/api/parts/${encodeURIComponent(id)}`, json('PATCH', input)),
  deletePart: (id: string) => request<void>(`/api/parts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listVersions: (vehicleId: string) => request<VersionSummary[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/versions`),
  createVersion: (vehicleId: string, input: VersionCreate) =>
    request<VersionSummary>(`/api/vehicles/${encodeURIComponent(vehicleId)}/versions`, json('POST', input)),
  compare: (vehicleId: string, from: string, to = 'current') =>
    request<Comparison>(
      `/api/vehicles/${encodeURIComponent(vehicleId)}/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
  listChanges: (vehicleId: string, limit = 50) =>
    request<Change[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/changes?limit=${limit}`),

  listService: (limit = 20) => request<ServiceEntry[]>(`/api/service?limit=${limit}`),
  listVehicleService: (vehicleId: string) => request<ServiceEntry[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/service`),
  createService: (vehicleId: string, input: ServiceCreate) =>
    request<ServiceEntry>(`/api/vehicles/${encodeURIComponent(vehicleId)}/service`, soon(json('POST', input))),
  vehiclePerformance: (vehicleId: string) => request<LogPerformance[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/performance`),
  listFaultScans: (vehicleId: string) => request<FaultScan[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fault-scans`),
  saveFaultScan: (vehicleId: string, input: FaultScanCreate) =>
    request<FaultScan>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fault-scans`, json('POST', input)),
  deleteFaultScan: (id: string) => request<void>(`/api/fault-scans/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getWishlist: (vehicleId: string) => request<Wishlist>(`/api/vehicles/${encodeURIComponent(vehicleId)}/wishlist`),
  createWish: (vehicleId: string, input: WishCreate) =>
    request<WishItem>(`/api/vehicles/${encodeURIComponent(vehicleId)}/wishlist`, json('POST', input)),
  updateWish: (id: string, input: WishUpdate) => request<WishItem>(`/api/wishlist/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteWish: (id: string) => request<void>(`/api/wishlist/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  moveWish: (id: string, projectId: string) => request<Part>(`/api/wishlist/${encodeURIComponent(id)}/move`, json('POST', { projectId })),
  setWishlistBudget: (vehicleId: string, budgetCents: number | null) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(vehicleId)}`, json('PATCH', { wishlistBudgetCents: budgetCents })),
  getValue: (vehicleId: string) => request<VehicleValue>(`/api/vehicles/${encodeURIComponent(vehicleId)}/value`),
  createValueEstimate: (vehicleId: string, input: EstimateCreate) =>
    request<ValueEstimate>(`/api/vehicles/${encodeURIComponent(vehicleId)}/value-estimates`, json('POST', input)),
  deleteValueEstimate: (id: string) => request<void>(`/api/value-estimates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  setPurchase: (vehicleId: string, purchasePriceCents: number | null, purchaseDate: string | null) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(vehicleId)}`, json('PATCH', { purchasePriceCents, purchaseDate })),
  getFuelLog: (vehicleId: string) => request<FuelLog>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fuel`),
  raiseMileage: (vehicleId: string, input: MileageReading) =>
    request<Vehicle>(`/api/vehicles/${encodeURIComponent(vehicleId)}/mileage`, soon(json('POST', input))),
  createFuel: (vehicleId: string, input: FuelCreate) =>
    request<FuelEntry>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fuel`, soon(json('POST', input))),
  deleteFuel: (id: string) => request<void>(`/api/fuel/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteService: (id: string) => request<void>(`/api/service/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listReminders: () => request<Reminder[]>('/api/reminders'),
  listVehicleReminders: (vehicleId: string) => request<Reminder[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/reminders`),
  createReminder: (vehicleId: string, input: ReminderCreate) =>
    request<Reminder>(`/api/vehicles/${encodeURIComponent(vehicleId)}/reminders`, json('POST', input)),
  deleteReminder: (id: string) => request<void>(`/api/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  costs: () => request<GarageCosts>('/api/costs'),
  listLogs: (vehicleId: string) => request<LogSummary[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/logs`),
  uploadLog: (vehicleId: string, file: File, options: { title?: string; versionId?: string } = {}) => {
    const body = new FormData();
    body.append('file', file);
    const query = new URLSearchParams();
    if (options.title) query.set('title', options.title);
    if (options.versionId) query.set('versionId', options.versionId);
    const suffix = query.size > 0 ? `?${query.toString()}` : '';
    return request<LogSummary>(`/api/vehicles/${encodeURIComponent(vehicleId)}/logs${suffix}`, { method: 'POST', body });
  },
  listCodingScans: (vehicleId: string) => request<CodingScan[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/coding-scans`),
  uploadCodingScan: (vehicleId: string, file: File, versionId?: string) => {
    const body = new FormData();
    body.append('file', file);
    const query = versionId ? `?${new URLSearchParams({ versionId }).toString()}` : '';
    return request<CodingScan>(`/api/vehicles/${encodeURIComponent(vehicleId)}/coding-scans${query}`, { method: 'POST', body });
  },
  updateCodingScan: (id: string, versionId: string | null) => request<CodingScan>(`/api/coding-scans/${encodeURIComponent(id)}`, json('PATCH', { versionId })),
  deleteCodingScan: (id: string) => request<void>(`/api/coding-scans/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  saveRecording: (vehicleId: string, input: RecordingCreate) => request<LogSummary>(`/api/vehicles/${encodeURIComponent(vehicleId)}/logs/recorded`, json('POST', input)),
  getLog: (id: string) => request<LogDetail>(`/api/logs/${encodeURIComponent(id)}`),
  updateLog: (id: string, input: LogUpdate) =>
    request<LogSummary>(`/api/logs/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteLog: (id: string) => request<void>(`/api/logs/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listHotspots: (vehicleId: string) => request<Hotspot[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/hotspots`),
  createHotspot: (vehicleId: string, input: HotspotCreate) =>
    request<Hotspot>(`/api/vehicles/${encodeURIComponent(vehicleId)}/hotspots`, json('POST', input)),
  updateHotspot: (id: string, input: HotspotUpdate) => request<Hotspot>(`/api/hotspots/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteHotspot: (id: string) => request<void>(`/api/hotspots/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  vehicleCosts: (vehicleId: string) => request<VehicleCosts>(`/api/vehicles/${encodeURIComponent(vehicleId)}/costs`),
  getTimeline: (vehicleId: string) => request<Timeline>(`/api/vehicles/${encodeURIComponent(vehicleId)}/timeline`),
  listFixedCosts: (vehicleId: string) => request<FixedCost[]>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fixed-costs`),
  createFixedCost: (vehicleId: string, input: FixedCostCreate) => request<FixedCost>(`/api/vehicles/${encodeURIComponent(vehicleId)}/fixed-costs`, json('POST', input)),
  updateFixedCost: (id: string, input: FixedCostUpdate) => request<FixedCost>(`/api/fixed-costs/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteFixedCost: (id: string) => request<void>(`/api/fixed-costs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

/** Full backup (database and uploads) as ZIP download. */
export const BACKUP_URL = '/api/backup';

export const fileUrl = (id: string) => `/api/files/${encodeURIComponent(id)}`;
