import type {
  BodyType,
  DocumentCategory,
  FixedCostKind,
  FuelType,
  GaugeStyle,
  PartCategory,
  PartStatus,
  PerformanceSegment,
  ProjectStatus,
  ServiceType,
  StockUnit,
  WebhookEvent,
  WishPriority,
} from './constants.js';

/** JSON shapes of the API's answers. */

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
  bodyType: BodyType | null;
  /** Together with those of the other vehicles, it decides the scale of the garage. */
  lengthMm: number | null;
  fuelType: FuelType | null;
  displacementCcm: number | null;
  /** CO₂ emission in g/km as in the registration certificate. */
  co2GPerKm: number | null;
  licensePlate: string | null;
  mileageKm: number | null;
  notes: string | null;
  coverFileId: string | null;
  /** Owner-supplied 2D side view, shown instead of the drawing of the body type. */
  sideViewFileId: string | null;
  /** Budget for the parts wish list, in euro cents. */
  wishlistBudgetCents: number | null;
  /** Purchase price in euro cents, the start of the invested sum. */
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  createdAt: string;
  updatedAt: string;
}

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

/** Names the vehicle of an entry in lists across all vehicles. */
export interface VehicleTag {
  vehicleLabel: string;
  vehiclePlate: string | null;
}

/** A document with an expiry date, as listed across all vehicles. */
export interface ExpiringDocument extends StoredFile, VehicleTag {
  due: DueInfo;
}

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

export interface ProjectSummary extends Project, VehicleTag {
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

/** A value of a control unit that OBD-II does not define, read with an own request. */
export interface CustomPid {
  id: string;
  name: string;
  unit: string;
  /** Service and identifier, e.g. "22F40C". */
  request: string;
  /** CAN address of the control unit, e.g. "7E1"; null asks all of them. */
  header: string | null;
  formula: string;
  /** Range of the gauge. */
  min: number;
  max: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardGauge {
  /** Two digits of an OBD-II PID or the id of a `CustomPid`. */
  pid: string;
  style: GaugeStyle;
  /** Marked as a warning from this value on. */
  warnFrom: number | null;
}

export interface Dashboard {
  id: string;
  name: string;
  gauges: DashboardGauge[];
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptStatus {
  /** Whether the server has a key for the Claude API. */
  enabled: boolean;
}

/** What could be read on a photo; null for the rest. */
export interface FuelReceipt {
  date: string | null;
  volumeMl: number | null;
  totalCents: number | null;
  station: string | null;
  mileageKm: number | null;
}

export interface ServiceReceipt {
  type: ServiceType | null;
  title: string | null;
  date: string | null;
  mileageKm: number | null;
  costCents: number | null;
  workshop: string | null;
}

export interface Receipts {
  fuel: FuelReceipt;
  service: ServiceReceipt;
}

/** Lets another system read the state of the garage. */
export interface AccessKey {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** The secret is only known at this moment. */
export interface CreatedAccessKey extends AccessKey {
  secret: string;
}

/** An address that is told about events. */
export interface Webhook {
  id: string;
  name: string;
  url: string;
  events: WebhookEvent[];
  createdAt: string;
  /** Last message, whether it arrived or not. */
  lastSentAt: string | null;
  lastError: string | null;
}

export interface GarageStateDue {
  title: string;
  status: DueInfo['status'];
  date: string | null;
  daysLeft: number | null;
  kmLeft: number | null;
}

/** For sensors in Home Assistant and the like. Amounts are in euros. */
export interface GarageState {
  version: string;
  vehicles: {
    id: string;
    name: string;
    mileageKm: number | null;
    litresPer100Km: number | null;
    /** Service, parts, fixed costs and fuel of the current year. */
    costsThisYear: number;
    overdue: number;
    dueSoon: number;
    next: GarageStateDue | null;
    due: GarageStateDue[];
  }[];
  overdue: number;
  dueSoon: number;
  partsToBuy: number;
  partsOrdered: number;
  lowStock: number;
}

/** A part still to be bought or fitted, from any project. */
export interface ShoppingItem extends Part {
  projectTitle: string;
  vehicleLabel: string;
}

/** A consumable in the garage, such as oil or filters. */
export interface StockItem {
  id: string;
  /** The vehicle it fits, if it is not for all of them. */
  vehicleId: string | null;
  name: string;
  brand: string | null;
  partNumber: string | null;
  unit: StockUnit;
  /** In thousandths of the unit, to keep sums exact. */
  amountMilli: number;
  /** Below this amount it is on the shopping list. */
  minAmountMilli: number | null;
  /** Price of one unit in euro cents. */
  priceCents: number | null;
  /** Where it is kept. */
  place: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  parts: Part[];
}

/** Completing a project also freezes the build as a new version. */
export interface UpdatedProject extends ProjectDetail {
  createdVersion: { id: string; number: number; label: string } | null;
}

export interface VersionSummary {
  id: string;
  vehicleId: string;
  number: number;
  label: string;
  note: string | null;
  projectId: string | null;
  createdAt: string;
  /** The day the car became what the version describes; null if it has been like that from the beginning. */
  since: string | null;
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
  entity: 'vehicle' | 'project' | 'part' | 'version' | 'service' | 'reminder' | 'log' | 'fuel' | 'fault' | 'wish' | 'value' | 'fixedCost' | 'coding';
  entityId: string;
  action: 'create' | 'update' | 'delete';
  label: string;
  diff: FieldDiff;
  createdAt: string;
}

/** With the name of the vehicle in lists across all of them. */
export interface ServiceEntry extends Partial<VehicleTag> {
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
}

export type DueStatus = 'overdue' | 'soon' | 'ok' | 'done' | 'unknown';

export interface DueInfo {
  nextDate: string | null;
  nextKm: number | null;
  daysLeft: number | null;
  kmLeft: number | null;
  status: DueStatus;
}

export interface Reminder extends VehicleTag {
  id: string;
  vehicleId: string;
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
  /** When the due mileage is likely reached at the pace of the last twelve months; null if that is unknown. */
  expectedDate: string | null;
}

/** Something that happened to a vehicle. */
export interface TimelineEntry {
  /** Unique among the entries of one kind. */
  id: string;
  kind: 'purchase' | 'service' | 'part' | 'measurement';
  title: string;
  /** Workshop, or brand and part number. */
  detail: string | null;
  date: string;
  /** Null if there are too few odometer readings to tell. */
  mileageKm: number | null;
  /** Set if the mileage was not written down but follows from the readings before and after that day. */
  estimated: boolean;
  costCents: number | null;
  /** Page of the app that shows it. */
  path: string;
}

/** The past of a vehicle along its odometer. */
export interface Timeline {
  /** Oldest first. */
  entries: TimelineEntry[];
  /** What the odometer showed on 1 January of the years since the first entry. */
  years: { year: number; mileageKm: number }[];
  /** Day of the last odometer reading. */
  readingDate: string | null;
  /** Pace of the twelve months before that; null if there are too few or only old readings. */
  kmPerMonth: number | null;
}

/** What was spent in some time, by kind. */
export interface Spending {
  serviceCents: number;
  partsCents: number;
  /** Payments that were due until today. */
  fixedCents: number;
  fuelCents: number;
  /** All four kinds together. */
  totalCents: number;
}

export interface CostSummary {
  totalServiceCents: number;
  totalPartsCents: number;
  totalFixedCents: number;
  totalFuelCents: number;
  totalCents: number;
  /** Newest first, only years with costs. */
  byYear: (Spending & { year: number })[];
  /** The last twelve months including the current one, as "2026-03". Oldest first, also those without costs. */
  byMonth: (Spending & { month: string })[];
  /** These months together, and the twelve before them. */
  lastTwelveMonths: Spending;
  twelveMonthsBefore: Spending;
  byServiceType: { type: ServiceType; cents: number }[];
}

/** What a kilometre costs, without parts and loss of value. */
export interface RunningCosts {
  /** Service and fixed costs count between the first and the last odometer reading. */
  from: string;
  to: string;
  distanceKm: number;
  serviceCentsPerKm: number;
  fixedCentsPerKm: number;
  /** From the fuel log, which may have started later; null without one. */
  fuelCentsPerKm: number | null;
}

export interface VehicleCosts extends CostSummary {
  running: RunningCosts | null;
}

/** Costs of all vehicles together, and in the last twelve months of each of them. */
export interface GarageCosts extends CostSummary {
  byVehicle: (Spending & VehicleTag & { vehicleId: string; running: RunningCosts | null })[];
}

/** An amount that is paid regularly. */
export interface FixedCost {
  id: string;
  vehicleId: string;
  kind: FixedCostKind;
  title: string;
  amountCents: number;
  /** Months between two payments. */
  intervalMonths: number;
  /** Day of the first payment. */
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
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
  segment: PerformanceSegment;
  seconds: number;
  startT: number;
  /** Speed at the end of the run in km/h. */
  endKmh: number;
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

/** From one full tank to the next one, which is the entry. */
export interface FuelInterval {
  entryId: string;
  distanceKm: number;
  volumeMl: number;
  totalCents: number;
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

/** Self tests the control unit supports, and whether they have run since the codes were cleared. */
export interface Readiness {
  engine: 'spark' | 'compression';
  monitors: { id: string; complete: boolean }[];
}

/** Values at the moment a fault code was stored. */
export interface FreezeFrame {
  code: string;
  values: { pid: string; value: number }[];
}

/** Result of a self test (mode 06) as sent by the car: 16-bit numbers, scaled by `unit` of SAE J1979. */
export interface MonitorTest {
  monitor: number;
  test: number;
  unit: number;
  value: number;
  min: number;
  max: number;
}

export interface FaultScan {
  id: string;
  vehicleId: string;
  action: 'read' | 'clear';
  milOn: boolean | null;
  stored: string[];
  pending: string[];
  /** Null for what the car or the adapter did not answer. */
  readiness: Readiness | null;
  freezeFrame: FreezeFrame | null;
  monitorTests: MonitorTest[] | null;
  source: string | null;
  createdAt: string;
}

/** Part number, software and coding of a control unit; null for what it did not tell. */
export interface CodedPart {
  partNumber: string | null;
  /** Name and software version as the unit reports them. */
  component: string | null;
  coding: string | null;
}

export interface ControlUnit extends CodedPart {
  /** Two digits as in VCDS, e.g. "09". */
  address: string;
  name: string;
  /** Units behind this one, such as the wiper motor. */
  subsystems: (CodedPart & { number: number })[];
}

/** A VCDS Auto-Scan. */
export interface CodingScan {
  id: string;
  vehicleId: string;
  versionId: string | null;
  /** Local time without a zone; null if the file did not tell. */
  scannedAt: string | null;
  mileageKm: number | null;
  originalName: string;
  units: ControlUnit[];
  createdAt: string;
}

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

export interface VehicleValue {
  purchasePriceCents: number | null;
  purchaseDate: string | null;
  invested: { purchaseCents: number; partsCents: number; serviceCents: number; totalCents: number };
  /** What had been invested in total by the end of each day on which something was spent, oldest first. */
  investedByDay: { date: string; totalCents: number }[];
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

/** Path of the calendar with all due dates; null while it is turned off. */
export interface CalendarFeed {
  path: string | null;
}

/** A browser that gets notifications. */
export interface PushDevice {
  id: string;
  name: string;
  /** Address at the browser's push service; tells a browser which entry is its own. */
  endpoint: string;
  createdAt: string;
}

export interface PushStatus {
  /** Key a browser needs to subscribe. */
  publicKey: string;
  devices: PushDevice[];
}

/** Content of a notification, read by the service worker. */
export interface PushMessage {
  title: string;
  body: string;
  /** Page that opens on a tap. */
  path: string;
}

/** Why a backup did not work. */
export type BackupProblem = 'diskFull' | 'notWritable' | 'unreachable' | 'stuck' | 'other';

/** The automatic backups in one folder. */
export interface BackupFolder {
  /** When the newest one was made; null if there is none or the folder could not be read. */
  newestAt: string | null;
  count: number;
  /** Set until a backup works again. */
  failure: { since: string; problem: BackupProblem } | null;
}

export interface BackupStatus {
  /** Null while daily backups are turned off. */
  daily: BackupFolder | null;
  /** Second folder, null without one. On the same disk it does not help when that breaks. */
  copy: (BackupFolder & { sameDisk: boolean }) | null;
}
