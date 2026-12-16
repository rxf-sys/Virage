import { sql } from 'drizzle-orm';
import { type AnySQLiteColumn, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
  licensePlate: text('license_plate'),
  mileageKm: integer('mileage_km'),
  notes: text('notes'),
  coverFileId: text('cover_file_id').references((): AnySQLiteColumn => files.id, { onDelete: 'set null' }),
  ...timestamps,
});

export const files = sqliteTable(
  'files',
  {
    id: text('id').primaryKey(),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['photo', 'document'] }).notNull(),
    category: text('category', { enum: ['registration', 'approval', 'invoice', 'inspection', 'other'] }),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storageName: text('storage_name').notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('files_vehicle_idx').on(table.vehicleId)],
);

export const PROJECT_STATUSES = ['planned', 'active', 'done'] as const;
export const PART_STATUSES = ['planned', 'ordered', 'installed', 'removed'] as const;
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
    entity: text('entity', { enum: ['vehicle', 'project', 'part', 'version', 'service', 'reminder'] }).notNull(),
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

export interface SnapshotPart {
  id: string;
  name: string;
  brand: string | null;
  partNumber: string | null;
  category: string;
  priceCents: number | null;
  quantity: number;
  projectId: string;
}

export interface VehicleSnapshot {
  vehicle: Record<string, string | number | null>;
  parts: SnapshotPart[];
}

export type VehicleRow = typeof vehicles.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type PartRow = typeof parts.$inferSelect;
export type ChangeRow = typeof changes.$inferSelect;
export type VersionRow = typeof versions.$inferSelect;
export type ServiceEntryRow = typeof serviceEntries.$inferSelect;
export type ReminderRow = typeof reminders.$inferSelect;
