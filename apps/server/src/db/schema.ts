import { sql } from 'drizzle-orm';
import { type AnySQLiteColumn, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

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

export type VehicleRow = typeof vehicles.$inferSelect;
export type FileRow = typeof files.$inferSelect;
