import type { BodyType, DocumentCategory, FuelType, PartCategory, PartStatus, ProjectStatus, ServiceType, WishPriority } from '@virage/shared';

/** The API's types and value sets, plus their German labels. */
export * from '@virage/shared';

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  registration: 'Fahrzeugpapiere',
  approval: 'Gutachten & ABE',
  invoice: 'Rechnungen',
  inspection: 'HU & Prüfberichte',
  insurance: 'Versicherung',
  other: 'Sonstiges',
};

export const BODY_TYPE_LABELS: Record<BodyType, string> = {
  hatchback: 'Schrägheck',
  saloon: 'Limousine',
  estate: 'Kombi',
  coupe: 'Coupé',
  convertible: 'Cabrio',
  suv: 'SUV',
  mpv: 'Van',
  van: 'Kastenwagen',
  pickup: 'Pick-up',
};

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  petrol: 'Benzin',
  diesel: 'Diesel',
  electric: 'Elektro',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Geplant',
  active: 'In Arbeit',
  done: 'Abgeschlossen',
};

export const PART_STATUS_LABELS: Record<PartStatus, string> = {
  planned: 'Geplant',
  ordered: 'Bestellt',
  installed: 'Verbaut',
  removed: 'Ausgebaut',
};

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

export const WISH_PRIORITY_LABELS: Record<WishPriority, string> = {
  high: 'Hoch',
  medium: 'Mittel',
  low: 'Niedrig',
};
