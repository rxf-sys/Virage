import {
  BODY_TYPES,
  type ControlUnit,
  type DashboardGauge,
  DOCUMENT_CATEGORIES,
  FIXED_COST_KINDS,
  type FreezeFrame,
  FUEL_TYPES,
  type LogChannel,
  type MonitorTest,
  PART_CATEGORIES,
  PART_STATUSES,
  PROJECT_STATUSES,
  type Readiness,
  SERVICE_TYPES,
  STOCK_UNITS,
  type SnapshotPart,
  type WebhookEvent,
  WISH_PRIORITIES,
} from '@virage/shared';
import { sql } from 'drizzle-orm';
import { type AnySQLiteColumn, blob, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
};

export const vehicles = sqliteTable('vehicles', {
  id: text('id').primaryKey(),
  make: text('make').notNull(),
  model: text('model').notNull(),
  variant: text('variant'),
  vin: text('vin'),
  hsn: text('hsn'),
  tsn: text('tsn'),
  firstRegistration: text('first_registration'),
  engineCode: text('engine_code'),
  gearbox: text('gearbox'),
  colorName: text('color_name'),
  colorCode: text('color_code'),
  powerKw: integer('power_kw'),
  weightKg: integer('weight_kg'),
  bodyType: text('body_type', { enum: BODY_TYPES }),
  lengthMm: integer('length_mm'),
  fuelType: text('fuel_type', { enum: FUEL_TYPES }),
  displacementCcm: integer('displacement_ccm'),
  /** CO₂ emission in g/km; with the two above the base of the vehicle tax. */
  co2GPerKm: integer('co2_g_per_km'),
  licensePlate: text('license_plate'),
  mileageKm: integer('mileage_km'),
  notes: text('notes'),
  coverFileId: text('cover_file_id').references((): AnySQLiteColumn => files.id, { onDelete: 'set null' }),
  /** Owner-supplied 2D side view shown instead of the drawing of the body type. */
  sideViewFileId: text('side_view_file_id').references((): AnySQLiteColumn => files.id, { onDelete: 'set null' }),
  /** Budget for the parts wish list, in euro cents. */
  wishlistBudgetCents: integer('wishlist_budget_cents'),
  /** What the owner paid for the vehicle, in euro cents. */
  purchasePriceCents: integer('purchase_price_cents'),
  purchaseDate: text('purchase_date'),
  ...timestamps,
});

export const files = sqliteTable(
  'files',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['photo', 'document', 'model', 'sideview'] }).notNull(),
    category: text('category', { enum: DOCUMENT_CATEGORIES }),
    /** Documents only: last day of validity (insurance, HU report, permit). */
    expiresOn: text('expires_on'),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storageName: text('storage_name').notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('files_vehicle_idx').on(table.vehicleId)],
);

export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: PROJECT_STATUSES }).notNull().default('planned'),
    /** Planned budget in euro cents. */
    budgetCents: integer('budget_cents'),
    completedAt: text('completed_at'),
    ...timestamps,
  },
  (table) => [index('projects_vehicle_idx').on(table.vehicleId)],
);

export const parts = sqliteTable(
  'parts',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    brand: text('brand'),
    partNumber: text('part_number'),
    category: text('category', { enum: PART_CATEGORIES }).notNull().default('other'),
    status: text('status', { enum: PART_STATUSES }).notNull().default('planned'),
    /** Unit price in euro cents. */
    priceCents: integer('price_cents'),
    quantity: integer('quantity').notNull().default(1),
    /** Whether the part needs a registration entry (Eintragung) or approval. */
    needsApproval: integer('needs_approval', { mode: 'boolean' }).notNull().default(false),
    installedAt: text('installed_at'),
    installedMileageKm: integer('installed_mileage_km'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('parts_project_idx').on(table.projectId), index('parts_vehicle_idx').on(table.vehicleId)],
);

/** Append-only log of every change to a vehicle, its projects and parts. */
export const changes = sqliteTable(
  'changes',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    entity: text('entity', { enum: ['vehicle', 'project', 'part', 'version', 'service', 'reminder', 'log', 'fuel', 'fault', 'wish', 'value', 'fixedCost', 'coding'] }).notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action', { enum: ['create', 'update', 'delete'] }).notNull(),
    /** Short human-readable label of the entity at the time of the change. */
    label: text('label').notNull(),
    /** JSON object of changed fields: { field: [before, after] }. */
    diff: text('diff', { mode: 'json' }).$type<Record<string, [unknown, unknown]>>().notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('changes_vehicle_idx').on(table.vehicleId, table.createdAt)],
);

/** Frozen snapshot of a vehicle's spec and installed parts. */
export const versions = sqliteTable(
  'versions',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    label: text('label').notNull(),
    note: text('note'),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),
    snapshot: text('snapshot', { mode: 'json' }).$type<VehicleSnapshot>().notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [uniqueIndex('versions_vehicle_number_idx').on(table.vehicleId, table.number)],
);

/** A maintenance or repair done on a vehicle (service book entry). */
export const serviceEntries = sqliteTable(
  'service_entries',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    type: text('type', { enum: SERVICE_TYPES }).notNull(),
    title: text('title').notNull(),
    date: text('date').notNull(),
    mileageKm: integer('mileage_km'),
    costCents: integer('cost_cents'),
    workshop: text('workshop'),
    notes: text('notes'),
    /** Invoice or report stored with the vehicle's documents. */
    fileId: text('file_id').references(() => files.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (table) => [index('service_vehicle_idx').on(table.vehicleId, table.date)],
);

/** Recurring task, due by time interval, mileage interval or a fixed date/mileage. */
export const reminders = sqliteTable(
  'reminders',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    type: text('type', { enum: SERVICE_TYPES }).notNull(),
    title: text('title').notNull(),
    intervalMonths: integer('interval_months'),
    intervalKm: integer('interval_km'),
    lastDoneDate: text('last_done_date'),
    lastDoneKm: integer('last_done_km'),
    /** Fixed due date, used when there is no time interval or nothing done yet. */
    dueDate: text('due_date'),
    dueKm: integer('due_km'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('reminders_vehicle_idx').on(table.vehicleId)],
);

/** An imported measuring log (e.g. a VCDS CSV) with its parsed channels. */
export const logs = sqliteTable(
  'logs',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    /** Build version the log was recorded with, for before/after comparisons. */
    versionId: text('version_id').references(() => versions.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    notes: text('notes'),
    format: text('format', { enum: ['vcds', 'obd'] }).notNull(),
    recordedAt: text('recorded_at'),
    source: text('source'),
    originalName: text('original_name').notNull(),
    storageName: text('storage_name').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    durationS: real('duration_s').notNull(),
    sampleCount: integer('sample_count').notNull(),
    channels: text('channels', { mode: 'json' }).$type<LogChannel[]>().notNull(),
    series: text('series', { mode: 'json' }).$type<Record<string, [number[], number[]]>>().notNull(),
    markers: text('markers', { mode: 'json' }).$type<number[]>().notNull(),
    ...timestamps,
  },
  (table) => [index('logs_vehicle_idx').on(table.vehicleId)],
);

/** A marker on the vehicle's 3D model, optionally linked to a part. */
export const hotspots = sqliteTable(
  'hotspots',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    partId: text('part_id').references(() => parts.id, { onDelete: 'set null' }),
    label: text('label').notNull(),
    note: text('note'),
    /** Position in model space (metres, y up). */
    x: real('x').notNull(),
    y: real('y').notNull(),
    z: real('z').notNull(),
    ...timestamps,
  },
  (table) => [index('hotspots_vehicle_idx').on(table.vehicleId)],
);

export interface VehicleSnapshot {
  vehicle: Record<string, string | number | null>;
  parts: SnapshotPart[];
}

/** A read-out or a clear of the engine control unit's fault memory via OBD. */
export const faultScans = sqliteTable(
  'fault_scans',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    action: text('action', { enum: ['read', 'clear'] }).notNull(),
    /** Check engine light; null when the adapter did not report it. */
    milOn: integer('mil_on', { mode: 'boolean' }),
    stored: text('stored', { mode: 'json' }).$type<string[]>().notNull(),
    pending: text('pending', { mode: 'json' }).$type<string[]>().notNull(),
    readiness: text('readiness', { mode: 'json' }).$type<Readiness>(),
    freezeFrame: text('freeze_frame', { mode: 'json' }).$type<FreezeFrame>(),
    monitorTests: text('monitor_tests', { mode: 'json' }).$type<MonitorTest[]>(),
    source: text('source'),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('fault_scans_vehicle_idx').on(table.vehicleId, table.createdAt)],
);

/** A VCDS Auto-Scan with the coding of every control unit. */
export const codingScans = sqliteTable(
  'coding_scans',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    versionId: text('version_id').references(() => versions.id, { onDelete: 'set null' }),
    scannedAt: text('scanned_at'),
    mileageKm: integer('mileage_km'),
    originalName: text('original_name').notNull(),
    /** The file as uploaded. */
    text: text('text').notNull(),
    units: text('units', { mode: 'json' }).$type<ControlUnit[]>().notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('coding_scans_vehicle_idx').on(table.vehicleId)],
);

/** A part the owner would like to buy, not yet planned in a project. */
export const wishItems = sqliteTable(
  'wish_items',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    brand: text('brand'),
    category: text('category', { enum: PART_CATEGORIES }).notNull().default('other'),
    /** Dealer or product page. */
    url: text('url'),
    /** Unit price in euro cents. */
    priceCents: integer('price_cents'),
    quantity: integer('quantity').notNull().default(1),
    priority: text('priority', { enum: WISH_PRIORITIES }).notNull().default('medium'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('wish_items_vehicle_idx').on(table.vehicleId)],
);

/** The owner's estimate of what the vehicle is worth on a date (e.g. from listings or an appraisal). */
export const valueEstimates = sqliteTable(
  'value_estimates',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    valueCents: integer('value_cents').notNull(),
    source: text('source'),
    notes: text('notes'),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('value_estimates_vehicle_idx').on(table.vehicleId, table.date)],
);

/** Passkeys that may log in to this instance. */
export const passkeys = sqliteTable('passkeys', {
  /** Credential ID, base64url. */
  id: text('id').primaryKey(),
  publicKey: blob('public_key', { mode: 'buffer' }).notNull(),
  /** Signature counter reported by the authenticator; most synced passkeys stay at 0. */
  counter: integer('counter').notNull(),
  transports: text('transports', { mode: 'json' }).$type<string[]>().notNull(),
  name: text('name').notNull(),
  lastUsedAt: text('last_used_at'),
  createdAt: timestamps.createdAt,
});

/** Logged-in browsers and the one-time login code created on the server. */
export const sessions = sqliteTable('sessions', {
  /** SHA-256 of the cookie value or code, so the database never holds a usable secret. */
  secretHash: text('secret_hash').primaryKey(),
  kind: text('kind', { enum: ['session', 'code'] }).notNull(),
  /** Removing a passkey ends the sessions it opened. */
  passkeyId: text('passkey_id').references(() => passkeys.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
  createdAt: timestamps.createdAt,
});

/** Amounts that are paid regularly, such as insurance and tax. */
export const fixedCosts = sqliteTable(
  'fixed_costs',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: FIXED_COST_KINDS }).notNull(),
    title: text('title').notNull(),
    amountCents: integer('amount_cents').notNull(),
    /** Months between two payments. */
    intervalMonths: integer('interval_months').notNull(),
    /** Day of the first payment. */
    startsOn: text('starts_on').notNull(),
    endsOn: text('ends_on'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('fixed_costs_vehicle_idx').on(table.vehicleId)],
);

export type FixedCostRow = typeof fixedCosts.$inferSelect;

/** Consumables in the garage, for one vehicle or for all of them. */
export const stockItems = sqliteTable('stock_items', {
  id: text('id').primaryKey(),
  vehicleId: text('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  brand: text('brand'),
  partNumber: text('part_number'),
  unit: text('unit', { enum: STOCK_UNITS }).notNull(),
  /** In thousandths of the unit, to keep sums exact. */
  amountMilli: integer('amount_milli').notNull(),
  minAmountMilli: integer('min_amount_milli'),
  /** Price of one unit in euro cents. */
  priceCents: integer('price_cents'),
  place: text('place'),
  notes: text('notes'),
  ...timestamps,
});

/** Values of the whole installation. */
export const settings = sqliteTable('settings', {
  key: text('key', { enum: ['calendarToken', 'pushKeys', 'backupFailures', 'backupNotice'] }).primaryKey(),
  value: text('value').notNull(),
});

/** Browsers that get notifications. */
export const pushDevices = sqliteTable('push_devices', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** Address at the browser's push service, with the keys that only this browser can decrypt messages of. */
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: timestamps.createdAt,
});

/** What was last sent about a reminder or document, so that nobody is told twice. */
export const dueNotices = sqliteTable('due_notices', {
  itemId: text('item_id').primaryKey(),
  stage: text('stage').notNull(),
});

/** Values of control units that OBD-II does not define. */
export const customPids = sqliteTable('custom_pids', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  request: text('request').notNull(),
  header: text('header'),
  formula: text('formula').notNull(),
  min: real('min').notNull(),
  max: real('max').notNull(),
  ...timestamps,
});

/** Own arrangements of gauges for live data. */
export const dashboards = sqliteTable('dashboards', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  gauges: text('gauges', { mode: 'json' }).$type<DashboardGauge[]>().notNull(),
  ...timestamps,
});

/** Keys other systems read the state of the garage with. Only a hash is kept. */
export const accessKeys = sqliteTable('access_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  secretHash: text('secret_hash').notNull().unique(),
  createdAt: timestamps.createdAt,
  lastUsedAt: text('last_used_at'),
});

/** Addresses that are told about events. */
export const webhooks = sqliteTable('webhooks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  events: text('events', { mode: 'json' }).$type<WebhookEvent[]>().notNull(),
  createdAt: timestamps.createdAt,
  /** Last message, whether it arrived or not. */
  lastSentAt: text('last_sent_at'),
  lastError: text('last_error'),
});

export type WebhookRow = typeof webhooks.$inferSelect;
export type PushDeviceRow = typeof pushDevices.$inferSelect;
export type PasskeyRow = typeof passkeys.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type VehicleRow = typeof vehicles.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type PartRow = typeof parts.$inferSelect;
export type ChangeRow = typeof changes.$inferSelect;
export type VersionRow = typeof versions.$inferSelect;
export type ServiceEntryRow = typeof serviceEntries.$inferSelect;
export type ReminderRow = typeof reminders.$inferSelect;
export type LogRow = typeof logs.$inferSelect;
export type HotspotRow = typeof hotspots.$inferSelect;
export type FuelEntryRow = typeof fuelEntries.$inferSelect;
export type WishItemRow = typeof wishItems.$inferSelect;

/** A refuelling: one entry of the fuel log. */
export const fuelEntries = sqliteTable(
  'fuel_entries',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    mileageKm: integer('mileage_km').notNull(),
    /** Fuel in millilitres, to keep sums exact. */
    volumeMl: integer('volume_ml').notNull(),
    totalCents: integer('total_cents').notNull(),
    /** Tank filled to the brim; consumption is measured between two full fills. */
    fullTank: integer('full_tank', { mode: 'boolean' }).notNull().default(true),
    station: text('station'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('fuel_vehicle_idx').on(table.vehicleId, table.mileageKm)],
);
