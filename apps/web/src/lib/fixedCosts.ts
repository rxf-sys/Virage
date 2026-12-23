import { vehicleTax } from '@virage/shared';
import { formatDate } from './format';
import { formatEuro } from './money';
import type { FixedCost, FixedCostKind, Vehicle } from './types';

export const FIXED_COST_LABELS: Record<FixedCostKind, string> = {
  insurance: 'Versicherung',
  tax: 'Kfz-Steuer',
  parking: 'Garage & Stellplatz',
  membership: 'Schutzbrief & Club',
  leasing: 'Leasing & Finanzierung',
  other: 'Sonstiges',
};

export const INTERVAL_LABELS: Record<string, string> = { 1: 'monatlich', 3: 'vierteljährlich', 6: 'halbjährlich', 12: 'jährlich' };

export const yearlyCents = ({ amountCents, intervalMonths }: FixedCost) => (amountCents * 12) / intervalMonths;

export const hasEnded = ({ endsOn }: FixedCost, today: string) => endsOn !== null && endsOn < today;

/** What is paid at the moment. */
export const isRunning = (cost: FixedCost, today: string) => cost.startsOn <= today && !hasEnded(cost, today);

const TAX_FIELD_LABELS = { fuelType: 'Kraftstoff', firstRegistration: 'Erstzulassung', displacementCcm: 'Hubraum', co2GPerKm: 'CO₂-Wert' };

/** What the data of the car says about its tax. */
export function describeTax(vehicle: Vehicle, today: string): string {
  const tax = vehicleTax(vehicle, today);
  switch (tax.status) {
    case 'taxed':
      return `Kfz-Steuer nach den Fahrzeugdaten: ${formatEuro(tax.cents)} im Jahr.`;
    case 'exempt':
      return `Von der Kfz-Steuer befreit bis ${formatDate(tax.until)}.`;
    case 'incomplete':
      return `Für die Kfz-Steuer fehlt in den Fahrzeugdaten: ${tax.missing.map((field) => TAX_FIELD_LABELS[field]).join(', ')}.`;
    case 'unsupported':
      return 'Die Höhe der Kfz-Steuer steht im Steuerbescheid. Virage berechnet sie nur für Autos mit Erstzulassung ab dem 01.07.2009.';
  }
}
