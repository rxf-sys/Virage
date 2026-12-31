import type { BodyType, FuelType, Vehicle, VehicleCreate } from './types';

export const FORM_FIELDS = [
  'make',
  'model',
  'variant',
  'licensePlate',
  'vin',
  'hsn',
  'tsn',
  'firstRegistration',
  'engineCode',
  'gearbox',
  'colorName',
  'colorCode',
  'powerKw',
  'weightKg',
  'bodyType',
  'lengthMm',
  'fuelType',
  'displacementCcm',
  'co2GPerKm',
  'mileageKm',
  'notes',
] as const satisfies readonly (keyof VehicleCreate)[];

export type FormField = (typeof FORM_FIELDS)[number];
export type FormValues = Record<FormField, string>;
export type FormErrors = Partial<Record<FormField, string>>;

const INT_RANGES: Partial<Record<FormField, [number, number]>> = {
  powerKw: [1, 2000],
  weightKg: [100, 10000],
  lengthMm: [2000, 9000],
  displacementCcm: [50, 20_000],
  co2GPerKm: [0, 1000],
  mileageKm: [0, 3_000_000],
};

export const emptyForm = (): FormValues => Object.fromEntries(FORM_FIELDS.map((f) => [f, ''])) as FormValues;

export function formFromVehicle(vehicle: Vehicle): FormValues {
  const values = emptyForm();
  for (const field of FORM_FIELDS) {
    const value = vehicle[field];
    values[field] = value === null ? '' : String(value);
  }
  return values;
}

/** Validates the form and converts it to an API payload. Blank optional fields become null. */
export function formToInput(values: FormValues): { input?: VehicleCreate; errors: FormErrors } {
  const errors: FormErrors = {};
  const text = (field: FormField) => values[field].trim();
  const optional = (field: FormField) => text(field) || null;

  if (!text('make')) errors.make = 'Bitte die Marke angeben.';
  if (!text('model')) errors.model = 'Bitte das Modell angeben.';

  const vin = text('vin').toUpperCase();
  if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) {
    errors.vin = 'Die FIN hat 17 Zeichen, ohne I, O und Q.';
  }
  if (text('hsn') && !/^\d{4}$/.test(text('hsn'))) errors.hsn = 'Die HSN besteht aus 4 Ziffern.';
  if (text('tsn') && !/^[A-Za-z0-9]{3,10}$/.test(text('tsn'))) errors.tsn = 'Die TSN hat 3 bis 10 Buchstaben oder Ziffern.';

  const ints: Partial<Record<FormField, number | null>> = {};
  for (const [field, [min, max]] of Object.entries(INT_RANGES) as [FormField, [number, number]][]) {
    const raw = text(field).replace(/\./g, '');
    if (!raw) {
      ints[field] = null;
      continue;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      errors[field] = `Bitte eine ganze Zahl zwischen ${min.toLocaleString('de-DE')} und ${max.toLocaleString('de-DE')} eingeben.`;
    } else {
      ints[field] = n;
    }
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors,
    input: {
      make: text('make'),
      model: text('model'),
      variant: optional('variant'),
      licensePlate: optional('licensePlate'),
      vin: vin || null,
      hsn: optional('hsn'),
      tsn: optional('tsn'),
      firstRegistration: optional('firstRegistration'),
      engineCode: optional('engineCode'),
      gearbox: optional('gearbox'),
      colorName: optional('colorName'),
      colorCode: optional('colorCode'),
      powerKw: ints.powerKw ?? null,
      weightKg: ints.weightKg ?? null,
      // These two only have the values of their choices.
      bodyType: optional('bodyType') as BodyType | null,
      fuelType: optional('fuelType') as FuelType | null,
      lengthMm: ints.lengthMm ?? null,
      displacementCcm: ints.displacementCcm ?? null,
      co2GPerKm: ints.co2GPerKm ?? null,
      mileageKm: ints.mileageKm ?? null,
      notes: optional('notes'),
    },
  };
}
