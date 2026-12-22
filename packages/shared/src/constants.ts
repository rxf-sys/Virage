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
