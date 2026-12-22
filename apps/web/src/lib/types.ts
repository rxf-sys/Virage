/** Mirrors the server's JSON shapes (apps/server/src/routes). */

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  variant: string | null;
  vin: string | null;
  hsn: string | null;
  tsn: string | null;
  firstRegistration: string | null;
  engineCode: string | null;
  gearbox: string | null;
  colorName: string | null;
  colorCode: string | null;
  powerKw: number | null;
  weightKg: number | null;
  licensePlate: string | null;
  mileageKm: number | null;
  notes: string | null;
  coverFileId: string | null;
  /** Owner-supplied 2D side view, shown instead of the default silhouette. */
  sideViewFileId: string | null;
  /** Budget for the parts wish list, in euro cents. */
  wishlistBudgetCents: number | null;
  /** Purchase price in euro cents, the start of the invested sum. */
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export type VehicleInput = Omit<Vehicle, 'id' | 'coverFileId' | 'sideViewFileId' | 'wishlistBudgetCents' | 'purchasePriceCents' | 'purchaseDate' | 'createdAt' | 'updatedAt'>;

export const DOCUMENT_CATEGORIES = ['registration', 'approval', 'invoice', 'inspection', 'insurance', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  registration: 'Fahrzeugpapiere',
  approval: 'Gutachten & ABE',
  invoice: 'Rechnungen',
  inspection: 'HU & Prüfberichte',
  insurance: 'Versicherung',
  other: 'Sonstiges',
};

export interface StoredFile {
  id: string;
  vehicleId: string;
  kind: 'photo' | 'document' | 'model' | 'sideview';
  category: DocumentCategory | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  /** Documents only: last day of validity. */
  expiresOn: string | null;
  due: DueInfo | null;
  createdAt: string;
  url: string;
}

/** A document with an expiry date, as listed across all vehicles. */
export interface ExpiringDocument extends StoredFile {
  vehicleLabel: string;
  due: DueInfo;
}

export interface DocumentUpdate {
  category?: DocumentCategory;
  expiresOn?: string | null;
}

export const PROJECT_STATUSES = ['planned', 'active', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Geplant',
  active: 'In Arbeit',
  done: 'Abgeschlossen',
};

export const PART_STATUSES = ['planned', 'ordered', 'installed', 'removed'] as const;
export type PartStatus = (typeof PART_STATUSES)[number];
export const PART_STATUS_LABELS: Record<PartStatus, string> = {
  planned: 'Geplant',
  ordered: 'Bestellt',
  installed: 'Verbaut',
  removed: 'Ausgebaut',
};

export const PART_CATEGORIES = [
  'engine',
  'exhaust',
  'intake',
  'chassis',
  'brakes',
  'wheels',
  'exterior',
  'interior',
  'electrics',
  'maintenance',
  'other',
] as const;
export type PartCategory = (typeof PART_CATEGORIES)[number];
export const PART_CATEGORY_LABELS: Record<PartCategory, string> = {
  engine: 'Motor',
  exhaust: 'Abgasanlage',
  intake: 'Ansaugung',
  chassis: 'Fahrwerk',
  brakes: 'Bremsen',
  wheels: 'Räder & Reifen',
  exterior: 'Karosserie',
  interior: 'Innenraum',
  electrics: 'Elektrik',
  maintenance: 'Wartung',
  other: 'Sonstiges',
};

export interface Project {
  id: string;
  vehicleId: string;
  title: string;
  description: string | null;
  status: ProjectStatus;
  budgetCents: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary extends Project {
  vehicleLabel: string;
  partCount: number;
  totalCents: number;
  spentCents: number;
}

export interface Part {
  id: string;
  projectId: string;
  vehicleId: string;
  name: string;
  brand: string | null;
  partNumber: string | null;
  category: PartCategory;
  status: PartStatus;
  priceCents: number | null;
  quantity: number;
  needsApproval: boolean;
  installedAt: string | null;
  installedMileageKm: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  parts: Part[];
}

export type ProjectInput = Partial<Pick<Project, 'title' | 'description' | 'status' | 'budgetCents'>>;
export type PartInput = Partial<Omit<Part, 'id' | 'projectId' | 'vehicleId' | 'createdAt' | 'updatedAt'>>;

export interface VersionSummary {
  id: string;
  vehicleId: string;
  number: number;
  label: string;
  note: string | null;
  projectId: string | null;
  createdAt: string;
  partCount: number;
  partsValueCents: number;
}

export interface SnapshotPart {
  id: string;
  name: string;
  brand: string | null;
  partNumber: string | null;
  category: PartCategory;
  priceCents: number | null;
  quantity: number;
  projectId: string;
}

export type FieldDiff = Record<string, [unknown, unknown]>;

export interface VersionRef {
  id: string;
  number: number | null;
  label: string;
  createdAt: string | null;
}

export interface Comparison {
  from: VersionRef;
  to: VersionRef;
  diff: {
    vehicle: FieldDiff;
    partsAdded: SnapshotPart[];
    partsRemoved: SnapshotPart[];
    partsChanged: { id: string; name: string; changes: FieldDiff }[];
    costDeltaCents: number;
  };
}

export interface Change {
  id: string;
  vehicleId: string;
  entity: 'vehicle' | 'project' | 'part' | 'version' | 'service' | 'reminder' | 'log' | 'fuel' | 'fault' | 'wish' | 'value';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  label: string;
  diff: FieldDiff;
  createdAt: string;
}

export const SERVICE_TYPES = [
  'oil',
  'inspection',
  'hu',
  'brakes',
  'tires',
  'timing',
  'gearbox',
  'haldex',
  'sparkPlugs',
  'filters',
  'fluids',
  'repair',
  'other',
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];
export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  oil: 'Ölwechsel',
  inspection: 'Inspektion',
  hu: 'HU / AU',
  brakes: 'Bremsen',
  tires: 'Reifen',
  timing: 'Zahnriemen / Steuerkette',
  gearbox: 'Getriebeöl / DSG',
  haldex: 'Haldex',
  sparkPlugs: 'Zündkerzen',
  filters: 'Filter',
  fluids: 'Bremsflüssigkeit & Kühlmittel',
  repair: 'Reparatur',
  other: 'Sonstiges',
};

export interface ServiceEntry {
  id: string;
  vehicleId: string;
  type: ServiceType;
  title: string;
  date: string;
  mileageKm: number | null;
  costCents: number | null;
  workshop: string | null;
  notes: string | null;
  fileId: string | null;
  createdAt: string;
  updatedAt: string;
  vehicleLabel?: string;
}

export type ServiceEntryInput = Omit<ServiceEntry, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt' | 'vehicleLabel'>;

export type DueStatus = 'overdue' | 'soon' | 'ok' | 'done' | 'unknown';

export interface DueInfo {
  nextDate: string | null;
  nextKm: number | null;
  daysLeft: number | null;
  kmLeft: number | null;
  status: DueStatus;
}

export interface Reminder {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  type: ServiceType;
  title: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  lastDoneDate: string | null;
  lastDoneKm: number | null;
  dueDate: string | null;
  dueKm: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  due: DueInfo;
}

export type ReminderInput = Pick<
  Reminder,
  'type' | 'title' | 'intervalMonths' | 'intervalKm' | 'lastDoneDate' | 'lastDoneKm' | 'dueDate' | 'dueKm'
> & { notes?: string | null };

export interface CostSummary {
  totalServiceCents: number;
  totalPartsCents: number;
  byYear: { year: number; serviceCents: number; partsCents: number }[];
  byServiceType: { type: ServiceType; cents: number }[];
}

export interface LogChannel {
  id: string;
  name: string;
  unit: string | null;
  group: string | null;
  min: number;
  max: number;
  avg: number;
  count: number;
}

export interface LogSummary {
  id: string;
  vehicleId: string;
  versionId: string | null;
  title: string;
  notes: string | null;
  format: 'vcds' | 'obd';
  recordedAt: string | null;
  source: string | null;
  originalName: string;
  sizeBytes: number;
  durationS: number;
  sampleCount: number;
  channels: LogChannel[];
  markers: number[];
  createdAt: string;
  updatedAt: string;
  fileUrl: string;
}

export interface PerformanceRun {
  from: number;
  to: number;
  seconds: number;
  startT: number;
  /** Largest gap between samples during the run. */
  maxGapS: number;
}

export interface LogDetail extends LogSummary {
  series: Record<string, [number[], number[]]>;
  performance: PerformanceRun[];
}

/** Runs of one log, as listed per vehicle. */
export interface LogPerformance {
  logId: string;
  title: string;
  versionId: string | null;
  recordedAt: string;
  runs: PerformanceRun[];
}

export type Vec3 = [number, number, number];

export interface Hotspot {
  id: string;
  vehicleId: string;
  label: string;
  note: string | null;
  position: Vec3;
  part: Pick<Part, 'id' | 'name' | 'status' | 'projectId'> | null;
  createdAt: string;
  updatedAt: string;
}

export interface HotspotInput {
  label?: string;
  note?: string | null;
  partId?: string | null;
  x?: number;
  y?: number;
  z?: number;
}

export interface FuelEntry {
  id: string;
  vehicleId: string;
  date: string;
  mileageKm: number;
  /** Fuel in millilitres. */
  volumeMl: number;
  totalCents: number;
  fullTank: boolean;
  station: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FuelEntryInput = Omit<FuelEntry, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>;

export interface FuelInterval {
  entryId: string;
  distanceKm: number;
  volumeMl: number;
  litresPer100Km: number;
}

export interface FuelStats {
  entryCount: number;
  totalVolumeMl: number;
  totalCents: number;
  distanceKm: number;
  avgLitresPer100Km: number | null;
  centsPerKm: number | null;
  avgCentsPerLitre: number | null;
  intervals: FuelInterval[];
}

export interface FuelLog {
  entries: FuelEntry[];
  stats: FuelStats;
}

export interface FaultScan {
  id: string;
  vehicleId: string;
  action: 'read' | 'clear';
  milOn: boolean | null;
  stored: string[];
  pending: string[];
  source: string | null;
  createdAt: string;
}

export type FaultScanInput = Pick<FaultScan, 'action' | 'milOn' | 'stored' | 'pending' | 'source'>;

export const WISH_PRIORITIES = ['high', 'medium', 'low'] as const;
export type WishPriority = (typeof WISH_PRIORITIES)[number];
export const WISH_PRIORITY_LABELS: Record<WishPriority, string> = {
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};

export interface WishItem {
  id: string;
  vehicleId: string;
  name: string;
  brand: string | null;
  category: PartCategory;
  url: string | null;
  priceCents: number | null;
  quantity: number;
  priority: WishPriority;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type WishItemInput = Omit<WishItem, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>;

export interface Wishlist {
  items: WishItem[];
  budgetCents: number | null;
  totalCents: number;
  unpricedCount: number;
}

export interface ValueEstimate {
  id: string;
  vehicleId: string;
  date: string;
  valueCents: number;
  source: string | null;
  notes: string | null;
  /** What had been invested by the estimate's date. */
  investedCents: number;
  createdAt: string;
}

export type ValueEstimateInput = Pick<ValueEstimate, 'date' | 'valueCents' | 'source' | 'notes'>;

export interface VehicleValue {
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  invested: { purchaseCents: number; partsCents: number; serviceCents: number; totalCents: number };
  /** Oldest first. */
  estimates: ValueEstimate[];
}

/** `required` is false when the server runs without a login. */
export type AuthStatus = { required: false } | { required: true; authenticated: boolean; hasPasskeys: boolean };

export interface Passkey {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** The passkey this session was opened with. */
  current: boolean;
}
