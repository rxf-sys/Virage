import { FIXED_COST_LABELS } from './fixedCosts';
import { formatDate, formatNumber } from './format';
import { formatLitres } from './fuel';
import { formatEuro } from './money';
import {
  BODY_TYPE_LABELS,
  type BodyType,
  type Change,
  type FixedCostKind,
  FUEL_TYPE_LABELS,
  type FuelType,
  PART_CATEGORY_LABELS,
  PART_STATUS_LABELS,
  type PartCategory,
  type PartStatus,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
  SERVICE_TYPE_LABELS,
  type ServiceType,
} from './types';

/** German labels for fields that appear in diffs and the change log. */
export const FIELD_LABELS: Record<string, string> = {
  make: 'Marke',
  model: 'Modell',
  variant: 'Variante',
  vin: 'FIN',
  hsn: 'HSN',
  tsn: 'TSN',
  firstRegistration: 'Erstzulassung',
  engineCode: 'Motorkennbuchstaben',
  gearbox: 'Getriebe',
  colorName: 'Farbe',
  colorCode: 'Farbcode',
  powerKw: 'Leistung',
  weightKg: 'Leergewicht',
  bodyType: 'Karosserie',
  lengthMm: 'Länge',
  fuelType: 'Kraftstoff',
  displacementCcm: 'Hubraum',
  co2GPerKm: 'CO₂-Wert',
  licensePlate: 'Kennzeichen',
  mileageKm: 'Kilometerstand',
  notes: 'Notizen',
  title: 'Titel',
  description: 'Beschreibung',
  status: 'Status',
  budgetCents: 'Budget',
  name: 'Name',
  brand: 'Hersteller',
  partNumber: 'Teilenummer',
  category: 'Kategorie',
  priceCents: 'Preis',
  quantity: 'Menge',
  needsApproval: 'Eintragung nötig',
  installedAt: 'Verbaut am',
  installedMileageKm: 'Verbaut bei km',
  type: 'Art',
  date: 'Datum',
  costCents: 'Kosten',
  volumeMl: 'Menge',
  totalCents: 'Betrag',
  fullTank: 'Vollgetankt',
  station: 'Tankstelle',
  kind: 'Art',
  amountCents: 'Betrag',
  startsOn: 'Erste Zahlung',
  endsOn: 'Ende',
  workshop: 'Werkstatt',
  fileId: 'Dokument',
  intervalMonths: 'Intervall (Monate)',
  intervalKm: 'Intervall (km)',
  lastDoneDate: 'Zuletzt erledigt',
  lastDoneKm: 'Zuletzt bei km',
  dueDate: 'Fällig am',
  dueKm: 'Fällig bei km',
  versionId: 'Version',
};

export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;

/** Formats a raw field value for display; `entity` disambiguates status values. */
export function formatFieldValue(field: string, value: unknown, entity?: Change['entity']): string {
  if (value === null || value === undefined || value === '') return '–';
  switch (field) {
    case 'powerKw':
      return `${formatNumber(Number(value))} kW`;
    case 'weightKg':
      return `${formatNumber(Number(value))} kg`;
    case 'mileageKm':
    case 'installedMileageKm':
    case 'lastDoneKm':
    case 'dueKm':
    case 'intervalKm':
      return `${formatNumber(Number(value))} km`;
    case 'budgetCents':
    case 'priceCents':
    case 'costCents':
    case 'totalCents':
    case 'amountCents':
      return formatEuro(Number(value));
    case 'firstRegistration':
    case 'installedAt':
    case 'date':
    case 'lastDoneDate':
    case 'dueDate':
    case 'startsOn':
    case 'endsOn':
      return formatDate(String(value));
    case 'volumeMl':
      return formatLitres(Number(value));
    case 'needsApproval':
    case 'fullTank':
      return value ? 'Ja' : 'Nein';
    case 'intervalMonths':
      return `${value} Monate`;
    case 'displacementCcm':
      return `${formatNumber(Number(value))} cm³`;
    case 'co2GPerKm':
      return `${formatNumber(Number(value))} g/km`;
    case 'lengthMm':
      return `${formatNumber(Number(value))} mm`;
    case 'bodyType':
      return BODY_TYPE_LABELS[value as BodyType] ?? String(value);
    case 'fuelType':
      return FUEL_TYPE_LABELS[value as FuelType] ?? String(value);
    case 'kind':
      return FIXED_COST_LABELS[value as FixedCostKind] ?? String(value);
    case 'type':
      return SERVICE_TYPE_LABELS[value as ServiceType] ?? String(value);
    case 'category':
      return PART_CATEGORY_LABELS[value as PartCategory] ?? String(value);
    case 'status':
      return entity === 'project'
        ? (PROJECT_STATUS_LABELS[value as ProjectStatus] ?? String(value))
        : (PART_STATUS_LABELS[value as PartStatus] ?? String(value));
    default:
      return String(value);
  }
}

const ENTITY_LABELS: Record<Change['entity'], string> = {
  vehicle: 'Fahrzeug',
  project: 'Projekt',
  part: 'Teil',
  version: 'Version',
  service: 'Wartung',
  reminder: 'Erinnerung',
  log: 'Messfahrt',
  fuel: 'Tankfüllung',
  fault: 'Fehlerspeicher',
  wish: 'Wunsch',
  value: 'Wertschätzung',
  fixedCost: 'Fixkosten',
  coding: 'Codierungen',
};

/** One-line summary of a change log entry, e.g. "Teil hinzugefügt: Downpipe". */
export function describeChange(change: Change): string {
  const entity = ENTITY_LABELS[change.entity];
  if (change.entity === 'version') return `Version gespeichert: ${change.label}`;
  if (change.entity === 'fault' && change.action === 'create') {
    return change.label === 'Fehlerspeicher gelöscht' ? change.label : `Fehlerspeicher ausgelesen: ${change.label}`;
  }
  if (change.entity === 'service' && change.action === 'create') return `Wartung eingetragen: ${change.label}`;
  if (change.entity === 'reminder' && change.diff.lastDoneDate && Object.keys(change.diff).length <= 2) {
    return `Erinnerung zurückgesetzt: ${change.label}`;
  }
  if (change.entity === 'coding') {
    return `${change.label} ${change.action === 'create' ? 'hochgeladen' : change.action === 'update' ? 'einer anderen Version zugeordnet' : 'gelöscht'}`;
  }
  if (change.entity === 'wish' && change.action === 'create') return `Auf die Wunschliste: ${change.label}`;
  if (change.action === 'create') return `${entity} angelegt: ${change.label}`;
  if (change.action === 'delete') return `${entity} gelöscht: ${change.label}`;
  const statusChange = change.diff.status;
  if (statusChange && Object.keys(change.diff).length === 1) {
    return `${change.label}: ${formatFieldValue('status', statusChange[1], change.entity)}`;
  }
  return `${entity} geändert: ${change.label}`;
}

/** Field-level details of an update, e.g. ["Preis: 899,00 € → 849,00 €"]. Empty for create/delete. */
export function changeDetails(change: Change): string[] {
  if (change.action !== 'update') return [];
  return Object.entries(change.diff).map(
    ([field, [before, after]]) =>
      `${fieldLabel(field)}: ${formatFieldValue(field, before, change.entity)} → ${formatFieldValue(field, after, change.entity)}`,
  );
}

const dayTitle = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

/** Splits change log entries, newest first, into days as they were at the user's place. */
export function groupByDay(changes: Change[], now = new Date()): { day: string; entries: Change[] }[] {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const names = new Map([
    [dayTitle.format(now), 'Heute'],
    [dayTitle.format(yesterday), 'Gestern'],
  ]);
  const groups: { day: string; entries: Change[] }[] = [];
  for (const change of changes) {
    const date = dayTitle.format(new Date(change.createdAt));
    const day = names.get(date) ?? date;
    const last = groups.at(-1);
    if (last?.day === day) last.entries.push(change);
    else groups.push({ day, entries: [change] });
  }
  return groups;
}
