import type { Vehicle } from './types.js';

/**
 * German motor vehicle tax for passenger cars, § 9 KraftStG as of 22.12.2025. Only for cars first registered from
 * 01.07.2009 on, when the tax began to depend on CO₂. Older ones are taxed by emission class, which is not stored.
 */
const CO2_TAX_START = '2009-07-01';
const BANDS_START = '2021-01-01';

/** Cents for every 100 cm³ or part of it. */
const DISPLACEMENT_CENTS = { petrol: 200, diesel: 950 } as const;

/** Untaxed CO₂ in g/km by first registration, until the bands came. */
const FREE_CO2: [from: string, grams: number][] = [
  ['2014-01-01', 95],
  ['2012-01-01', 110],
  [CO2_TAX_START, 120],
];
const CO2_CENTS = 200;

/** From 2021 on, every gram costs what its band says. */
const CO2_BANDS: [above: number, cents: number][] = [
  [95, 200],
  [115, 220],
  [135, 250],
  [155, 290],
  [175, 340],
  [195, 400],
];

/** Electric cars are exempt for ten years (§ 3d), at most until this day. */
const EXEMPT_REGISTRATION = { from: '2011-05-18', to: '2030-12-31' };
const EXEMPT_YEARS = 10;
const EXEMPT_END = '2035-12-31';

export type VehicleTax =
  | { status: 'taxed'; cents: number }
  /** Free of tax up to and including this day. */
  | { status: 'exempt'; until: string }
  /** Fields that are needed and not filled in. */
  | { status: 'incomplete'; missing: ('fuelType' | 'firstRegistration' | 'displacementCcm' | 'co2GPerKm')[] }
  /** The tax notice has to tell. */
  | { status: 'unsupported' };

function co2Cents(firstRegistration: string, grams: number): number {
  if (firstRegistration < BANDS_START) {
    const free = FREE_CO2.find(([from]) => firstRegistration >= from)![1];
    return Math.max(0, grams - free) * CO2_CENTS;
  }
  return CO2_BANDS.reduce((sum, [above, cents], i) => {
    const end = CO2_BANDS[i + 1]?.[0] ?? Infinity;
    return sum + Math.max(0, Math.min(grams, end) - above) * cents;
  }, 0);
}

/** Last day before the anniversary. */
function lastExemptDay(firstRegistration: string): string {
  const date = new Date(`${firstRegistration}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + EXEMPT_YEARS);
  date.setUTCDate(date.getUTCDate() - 1);
  const day = date.toISOString().slice(0, 10);
  return day < EXEMPT_END ? day : EXEMPT_END;
}

/** Tax for a year, for a car that is registered on `today`. */
export function vehicleTax(vehicle: Pick<Vehicle, 'fuelType' | 'firstRegistration' | 'displacementCcm' | 'co2GPerKm'>, today: string): VehicleTax {
  const { fuelType, firstRegistration, displacementCcm, co2GPerKm } = vehicle;
  if (fuelType === 'electric' && firstRegistration !== null) {
    const isCovered = firstRegistration >= EXEMPT_REGISTRATION.from && firstRegistration <= EXEMPT_REGISTRATION.to;
    const until = lastExemptDay(firstRegistration);
    return isCovered && until >= today ? { status: 'exempt', until } : { status: 'unsupported' };
  }
  if (firstRegistration !== null && firstRegistration < CO2_TAX_START) return { status: 'unsupported' };
  if (fuelType === null || fuelType === 'electric' || firstRegistration === null || displacementCcm === null || co2GPerKm === null) {
    const needed = fuelType === 'electric' ? (['firstRegistration'] as const) : (['fuelType', 'firstRegistration', 'displacementCcm', 'co2GPerKm'] as const);
    return { status: 'incomplete', missing: needed.filter((field) => vehicle[field] === null) };
  }
  const cents = Math.ceil(displacementCcm / 100) * DISPLACEMENT_CENTS[fuelType] + co2Cents(firstRegistration, co2GPerKm);
  // Rounded down to whole euros.
  return { status: 'taxed', cents: Math.floor(cents / 100) * 100 };
}
