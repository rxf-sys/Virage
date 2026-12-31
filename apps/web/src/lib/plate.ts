import type { Reminder } from './types';

/** German plates have the seal between the district and the rest; `['M', 'VG 245']`. Others stay in one part. */
export function splitPlate(plate: string): [string] | [district: string, rest: string] {
  const [, district, letters, number] = /^([A-ZÄÖÜ]{1,3})[-\s]+([A-ZÄÖÜ]{1,2})\s*(\d{1,4}[EH]?)$/.exec(plate) ?? [];
  return district ? [district, `${letters} ${number}`] : [plate];
}

/** The colours of the inspection seal repeat every six years; brown was 2022 and comes back in 2028. */
const SEAL_COLORS = ['#8a5a33', '#e98bb0', '#3c9a52', '#e8792b', '#2f6fc4', '#f2c11d'];

export const sealColor = (year: number) => SEAL_COLORS[year % SEAL_COLORS.length]!;

/** The day until which a vehicle has to be inspected, as far as there is a reminder for it. */
export function nextInspection(reminders: Reminder[], vehicleId: string): string | undefined {
  return reminders
    .flatMap(({ vehicleId: id, type, due }) => (id === vehicleId && type === 'hu' && due.status !== 'done' && due.nextDate ? [due.nextDate] : []))
    .sort()[0];
}
