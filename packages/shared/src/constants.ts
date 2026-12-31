/** Fixed sets of values stored in the database and used by the API. */

export const DOCUMENT_CATEGORIES = ['registration', 'approval', 'invoice', 'inspection', 'insurance', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const PROJECT_STATUSES = ['planned', 'active', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PART_STATUSES = ['planned', 'ordered', 'installed', 'removed'] as const;
export type PartStatus = (typeof PART_STATUSES)[number];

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

/** What the amount of a consumable in stock is counted in. */
export const STOCK_UNITS = ['piece', 'litre', 'kilogram', 'metre'] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

export const GAUGE_STYLES = ['dial', 'bar', 'number'] as const;
export type GaugeStyle = (typeof GAUGE_STYLES)[number];
/** An adapter answers one request at a time, so every further value slows down the others. */
export const MAX_GAUGES = 6;

/** Forms that can be filled in from a photo. */
export const RECEIPT_KINDS = ['fuel', 'service'] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

/** What a webhook can be told about. */
export const WEBHOOK_EVENTS = ['change', 'due'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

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

export const WISH_PRIORITIES = ['high', 'medium', 'low'] as const;
export type WishPriority = (typeof WISH_PRIORITIES)[number];

/** Widths in pixels a photo can be requested in. */
export const IMAGE_WIDTHS = ['480', '960', '1600'] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** What is timed in every log with a speed channel: from one speed to another, or a distance from a standstill. */
export const PERFORMANCE_SEGMENTS = [
  { id: '0-100', from: 0, to: 100 },
  { id: '80-120', from: 80, to: 120 },
  { id: '100-200', from: 100, to: 200 },
  { id: 'quarter-mile', metres: 402.336 },
] as const;
export type PerformanceSegment = (typeof PERFORMANCE_SEGMENTS)[number]['id'];

export const FUEL_TYPES = ['petrol', 'diesel', 'electric'] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

/** Decides which drawing stands for a vehicle. A `van` carries goods, an `mpv` people. */
export const BODY_TYPES = ['hatchback', 'saloon', 'estate', 'coupe', 'convertible', 'suv', 'mpv', 'van', 'pickup'] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** What is paid regularly for a vehicle. */
export const FIXED_COST_KINDS = ['insurance', 'tax', 'parking', 'membership', 'leasing', 'other'] as const;
export type FixedCostKind = (typeof FIXED_COST_KINDS)[number];
/** Months between two payments. */
export const PAYMENT_INTERVALS = [1, 3, 6, 12] as const;
