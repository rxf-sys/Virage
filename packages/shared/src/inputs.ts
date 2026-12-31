import * as z from 'zod';
import {
  BODY_TYPES,
  DOCUMENT_CATEGORIES,
  FIXED_COST_KINDS,
  FUEL_TYPES,
  GAUGE_STYLES,
  IMAGE_WIDTHS,
  MAX_GAUGES,
  PART_CATEGORIES,
  PART_STATUSES,
  PAYMENT_INTERVALS,
  PROJECT_STATUSES,
  RECEIPT_KINDS,
  SERVICE_TYPES,
  STOCK_UNITS,
  WEBHOOK_EVENTS,
  WISH_PRIORITIES,
} from './constants.js';
import { compileFormula } from './formula.js';

/**
 * Request bodies and queries of the API. The server validates with these schemas, the web app uses their types.
 * Unknown fields are dropped.
 */

const MAX_CENTS = 100_000_000;
const MAX_KM = 3_000_000;
const MAX_NOTES = 5000;

const integer = (min: number, max: number) => z.int().min(min).max(max);
/** Required text; surrounding spaces do not count. */
const text = (max: number) => z.string().trim().min(1).max(max);
/** Optional text; blank means none. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable();
/** Optional identifier, stored in upper case. */
const optionalCode = (max: number, pattern?: RegExp) =>
  optionalText(max)
    .transform((value) => value?.toUpperCase() ?? null)
    .refine((value) => value === null || !pattern || pattern.test(value), 'has the wrong format');
const optionalDate = z.iso.date().nullable();
const reference = z.string().min(1);

/** Every field optional, but at least one given. */
const changesOf = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.partial().refine((value) => Object.keys(value).length > 0, 'at least one field is required');

export const idParams = z.object({ id: reference });

export const vehicleFields = z.object({
  make: text(60),
  model: text(80),
  variant: optionalText(80),
  // ISO 3779: 17 characters, no I, O or Q.
  vin: optionalCode(17, /^[A-HJ-NPR-Z0-9]{17}$/),
  hsn: optionalCode(4, /^[0-9]{4}$/),
  tsn: optionalCode(10, /^[A-Z0-9]{3,10}$/),
  firstRegistration: optionalDate,
  engineCode: optionalCode(10),
  gearbox: optionalText(60),
  colorName: optionalText(40),
  colorCode: optionalCode(10),
  powerKw: integer(1, 2000).nullable(),
  weightKg: integer(100, 10_000).nullable(),
  bodyType: z.enum(BODY_TYPES).nullable(),
  lengthMm: integer(2000, 9000).nullable(),
  fuelType: z.enum(FUEL_TYPES).nullable(),
  displacementCcm: integer(50, 20_000).nullable(),
  co2GPerKm: integer(0, 1000).nullable(),
  licensePlate: optionalCode(15),
  mileageKm: integer(0, MAX_KM).nullable(),
  notes: optionalText(MAX_NOTES),
  wishlistBudgetCents: integer(0, MAX_CENTS).nullable(),
  purchasePriceCents: integer(0, MAX_CENTS).nullable(),
  purchaseDate: optionalDate,
});
export const vehicleCreate = vehicleFields.partial().required({ make: true, model: true });
export const vehicleUpdate = changesOf(vehicleFields);
export type VehicleCreate = z.input<typeof vehicleCreate>;
export type VehicleUpdate = z.input<typeof vehicleUpdate>;

export const coverUpdate = z.object({ fileId: reference.nullable() });

export const fileUploadQuery = z.object({
  category: z.enum(DOCUMENT_CATEGORIES).optional(),
  /** Store an image as the vehicle's 2D side view instead of a photo. */
  kind: z.literal('sideview').optional(),
});
/** `w` asks for a smaller version of a photo. */
export const fileQuery = z.object({ w: z.enum(IMAGE_WIDTHS).optional() });
export const documentUpdate = changesOf(z.object({ category: z.enum(DOCUMENT_CATEGORIES), expiresOn: optionalDate }));
export type DocumentUpdate = z.input<typeof documentUpdate>;

export const projectFields = z.object({
  title: text(120),
  description: optionalText(MAX_NOTES),
  status: z.enum(PROJECT_STATUSES),
  budgetCents: integer(0, MAX_CENTS).nullable(),
});
export const projectCreate = projectFields.partial().required({ title: true });
export const projectUpdate = changesOf(projectFields);
export type ProjectCreate = z.input<typeof projectCreate>;
export type ProjectUpdate = z.input<typeof projectUpdate>;

export const partFields = z.object({
  name: text(120),
  brand: optionalText(60),
  partNumber: optionalText(60),
  category: z.enum(PART_CATEGORIES),
  status: z.enum(PART_STATUSES),
  /** Unit price in euro cents. */
  priceCents: integer(0, MAX_CENTS).nullable(),
  quantity: integer(1, 999),
  needsApproval: z.boolean(),
  installedAt: optionalDate,
  installedMileageKm: integer(0, MAX_KM).nullable(),
  notes: optionalText(MAX_NOTES),
});
export const partCreate = partFields.partial().required({ name: true });
export const partUpdate = changesOf(partFields);
export type PartCreate = z.input<typeof partCreate>;
export type PartUpdate = z.input<typeof partUpdate>;

const MAX_AMOUNT = 1_000_000_000;
export const stockFields = z.object({
  vehicleId: reference.nullable(),
  name: text(120),
  brand: optionalText(60),
  partNumber: optionalText(60),
  unit: z.enum(STOCK_UNITS),
  amountMilli: integer(0, MAX_AMOUNT),
  minAmountMilli: integer(1, MAX_AMOUNT).nullable(),
  priceCents: integer(0, MAX_CENTS).nullable(),
  place: optionalText(120),
  notes: optionalText(MAX_NOTES),
});
export const stockCreate = stockFields.partial().required({ name: true, unit: true, amountMilli: true });
export const stockUpdate = changesOf(stockFields);
/** Taken out if negative. */
export const stockMove = z.object({ changeMilli: integer(-MAX_AMOUNT, MAX_AMOUNT).refine((change) => change !== 0, 'must not be 0') });
export type StockCreate = z.input<typeof stockCreate>;
export type StockUpdate = z.input<typeof stockUpdate>;
export type StockMove = z.input<typeof stockMove>;

export const receiptParams = z.object({ kind: z.enum(RECEIPT_KINDS) });

export const accessKeyCreate = z.object({ name: text(60) });
export type AccessKeyCreate = z.input<typeof accessKeyCreate>;

export const webhookFields = z.object({
  name: text(60),
  url: z.url({ protocol: /^https?$/ }).max(2000),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).transform((events) => [...new Set(events)]),
});
export type WebhookCreate = z.input<typeof webhookFields>;

const gaugeLimit = z.number().min(-1_000_000).max(1_000_000);

const customPidFields = z.object({
  name: text(60),
  unit: z.string().trim().max(12),
  // Only services that read. Nothing here may write to a control unit or start a routine in it.
  request: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(01[0-9A-F]{2}|21[0-9A-F]{2}|22[0-9A-F]{4})$/, 'must be a request that reads, like 22F40C'),
  header: z
    .string()
    .regex(/^7E[0-7]$/)
    .nullable()
    .default(null),
  formula: z
    .string()
    .trim()
    .max(120)
    .refine((formula) => compileFormula(formula) !== null, 'must be a formula like (A*256+B)/10'),
  min: gaugeLimit,
  max: gaugeLimit,
});
export const customPidInput = customPidFields.refine(({ min, max }) => min < max, { path: ['max'], message: 'must be greater than min' });
export type CustomPidInput = z.input<typeof customPidInput>;

export const dashboardInput = z.object({
  name: text(60),
  gauges: z
    .array(z.object({ pid: z.string().regex(/^([0-9A-F]{2}|[\w-]{8,40})$/), style: z.enum(GAUGE_STYLES), warnFrom: gaugeLimit.nullable().default(null) }))
    .min(1)
    .max(MAX_GAUGES)
    .refine((gauges) => new Set(gauges.map(({ pid }) => pid)).size === gauges.length, 'must not show a value twice'),
});
export type DashboardInput = z.input<typeof dashboardInput>;

export const versionCreate = z.object({ label: text(120), note: optionalText(MAX_NOTES).optional() });
export type VersionCreate = z.input<typeof versionCreate>;
export const compareQuery = z.object({ from: reference, to: reference.optional() });

const limit = z.coerce.number().int().min(1).max(500);
export const changesQuery = z.object({ limit: limit.default(100) });
export const serviceQuery = z.object({ limit: limit.default(50) });

export const serviceFields = z.object({
  type: z.enum(SERVICE_TYPES),
  title: text(120),
  date: z.iso.date(),
  mileageKm: integer(0, MAX_KM).nullable(),
  costCents: integer(0, MAX_CENTS).nullable(),
  workshop: optionalText(120),
  notes: optionalText(MAX_NOTES),
  fileId: reference.nullable(),
});
/** Entries made offline bring their id along, so that a repeated request does not store them twice. */
const clientId = { id: z.uuid().optional() };
export const serviceCreate = serviceFields.partial().required({ type: true, title: true, date: true }).extend({
  ...clientId,
  /** The reminder it was entered for. Without one it completes all reminders of its type. */
  reminderId: reference.optional(),
});
export const serviceUpdate = changesOf(serviceFields);
export type ServiceCreate = z.input<typeof serviceCreate>;

export const reminderFields = z.object({
  type: z.enum(SERVICE_TYPES),
  title: text(120),
  intervalMonths: integer(1, 240).nullable(),
  intervalKm: integer(100, 1_000_000).nullable(),
  lastDoneDate: optionalDate,
  lastDoneKm: integer(0, MAX_KM).nullable(),
  dueDate: optionalDate,
  dueKm: integer(0, MAX_KM).nullable(),
  notes: optionalText(MAX_NOTES),
});
export const reminderCreate = reminderFields.partial().required({ type: true, title: true });
export const reminderUpdate = changesOf(reminderFields);
export type ReminderCreate = z.input<typeof reminderCreate>;

export const fuelFields = z.object({
  date: z.iso.date(),
  mileageKm: integer(0, MAX_KM),
  volumeMl: integer(1, 500_000),
  totalCents: integer(0, 10_000_000),
  fullTank: z.boolean(),
  station: optionalText(120),
  notes: optionalText(MAX_NOTES),
});
export const fuelCreate = fuelFields.partial().required({ date: true, mileageKm: true, volumeMl: true, totalCents: true }).extend(clientId);
export const fuelUpdate = changesOf(fuelFields);
export type FuelCreate = z.input<typeof fuelCreate>;

export const mileageReading = z.object({ mileageKm: integer(0, MAX_KM) });
export type MileageReading = z.input<typeof mileageReading>;

export const fixedCostFields = z.object({
  kind: z.enum(FIXED_COST_KINDS),
  title: text(120),
  amountCents: integer(0, 10_000_000),
  intervalMonths: z.literal(PAYMENT_INTERVALS),
  startsOn: z.iso.date().refine((date) => date >= '1950-01-01', 'is too long ago'),
  endsOn: optionalDate,
  notes: optionalText(MAX_NOTES),
});
export const fixedCostCreate = fixedCostFields.partial({ endsOn: true, notes: true });
export const fixedCostUpdate = changesOf(fixedCostFields);
export type FixedCostCreate = z.input<typeof fixedCostCreate>;
export type FixedCostUpdate = z.input<typeof fixedCostUpdate>;

const faultCodes = z
  .array(z.string().regex(/^[PCBU][0-3][0-9A-F]{3}$/))
  .max(200)
  .refine((codes) => new Set(codes).size === codes.length, 'must not contain a code twice');
const word = integer(0, 0xffff);
const readiness = z.object({
  engine: z.enum(['spark', 'compression']),
  monitors: z.array(z.object({ id: z.string().max(30), complete: z.boolean() })).max(20),
});
const freezeFrame = z.object({
  code: z.string().regex(/^[PCBU][0-3][0-9A-F]{3}$/),
  values: z.array(z.object({ pid: z.string().max(4), value: z.number() })).max(50),
});
const monitorTests = z.array(z.object({ monitor: integer(0, 0xff), test: integer(0, 0xff), unit: integer(0, 0xff), value: word, min: word, max: word })).max(500);

export const faultScanCreate = z.object({
  action: z.enum(['read', 'clear']),
  milOn: z.boolean().nullable().default(null),
  stored: faultCodes.default([]),
  pending: faultCodes.default([]),
  readiness: readiness.nullable().default(null),
  freezeFrame: freezeFrame.nullable().default(null),
  monitorTests: monitorTests.nullable().default(null),
  source: optionalText(120).default(null),
});
export type FaultScanCreate = z.input<typeof faultScanCreate>;

export const wishFields = z.object({
  name: text(120),
  brand: optionalText(80),
  category: z.enum(PART_CATEGORIES),
  url: optionalText(2000).refine((value) => value === null || /^https?:\/\//.test(value), 'must start with http:// or https://'),
  priceCents: integer(0, MAX_CENTS).nullable(),
  quantity: integer(1, 999),
  priority: z.enum(WISH_PRIORITIES),
  notes: optionalText(MAX_NOTES),
});
export const wishCreate = wishFields.partial().required({ name: true });
export const wishUpdate = changesOf(wishFields);
export const wishMove = z.object({ projectId: reference });
export type WishCreate = z.input<typeof wishCreate>;
export type WishUpdate = z.input<typeof wishUpdate>;

export const estimateFields = z.object({
  date: z.iso.date(),
  valueCents: integer(0, MAX_CENTS),
  source: optionalText(120).default(null),
  notes: optionalText(MAX_NOTES).default(null),
});
export type EstimateCreate = z.input<typeof estimateFields>;

/** Model coordinates are metres; anything beyond this is a client bug. */
const coordinate = z.number().min(-50).max(50);
const hotspotFields = z.object({
  label: text(80),
  note: optionalText(2000),
  partId: reference.nullable(),
  x: coordinate,
  y: coordinate,
  z: coordinate,
});
export const hotspotCreate = hotspotFields.partial({ note: true, partId: true });
export const hotspotUpdate = changesOf(hotspotFields);
export type HotspotCreate = z.input<typeof hotspotCreate>;
export type HotspotUpdate = z.input<typeof hotspotUpdate>;

export const logUploadQuery = z.object({ title: optionalText(120).optional(), versionId: reference.optional() });
const samples = z.array(z.number()).max(200_000);
export const recordingCreate = z
  .object({
    title: text(120),
    versionId: reference.nullable().default(null),
    recordedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/),
    source: z.string().max(120),
    channels: z
      .array(z.object({ name: z.string().min(1).max(80), unit: z.string().max(20).nullable() }))
      .min(1)
      .max(64),
    /** Per channel: times in seconds from the start, values. */
    series: z.array(z.tuple([samples, samples])).max(64),
  })
  .refine(({ channels, series }) => channels.length === series.length, 'series must have one entry per channel')
  .refine(({ series }) => series.every(([times, values]) => times.length === values.length), 'times and values must have the same length');
export type RecordingCreate = z.input<typeof recordingCreate>;
export const logUpdate = changesOf(z.object({ title: text(120), notes: optionalText(MAX_NOTES), versionId: reference.nullable() }));
export type LogUpdate = z.input<typeof logUpdate>;

export const codingUploadQuery = z.object({ versionId: reference.optional() });
export const codingScanUpdate = z.object({ versionId: reference.nullable() });

export const loginCode = z.object({ code: z.string().max(50) });

export const calendarParams = z.object({ token: z.string().max(100) });
export const pushDeviceCreate = z.object({
  name: text(60),
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushDeviceCreate = z.input<typeof pushDeviceCreate>;
