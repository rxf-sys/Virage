import { formatDate, formatNumber, kwToPs } from './format';
import { FUEL_TYPE_LABELS, type Vehicle } from './types';

/** What identifies and describes the car, on its overview below the key figures. */
export function masterData(v: Vehicle): [string, string][] {
  return [
    ['Erstzulassung', formatDate(v.firstRegistration)],
    ['Kennzeichen', v.licensePlate ?? '–'],
    ['FIN', v.vin ?? '–'],
    ['HSN / TSN', v.hsn || v.tsn ? `${v.hsn ?? '–'} / ${v.tsn ?? '–'}` : '–'],
    ['Motor', [v.engineCode, v.displacementCcm && `${formatNumber(v.displacementCcm)} cm³`, v.fuelType && FUEL_TYPE_LABELS[v.fuelType]].filter(Boolean).join(' · ') || '–'],
    ['Getriebe', v.gearbox ?? '–'],
    ['Farbe', [v.colorName, v.colorCode].filter(Boolean).join(' · ') || '–'],
    ['Leergewicht', v.weightKg !== null ? `${formatNumber(v.weightKg)} kg` : '–'],
  ];
}

/** Everything about the car for the printed dossier. */
export const vehicleFacts = (v: Vehicle): [string, string][] => [
  ['Leistung', v.powerKw ? `${v.powerKw} kW · ${kwToPs(v.powerKw)} PS` : '–'],
  ['Kilometerstand', v.mileageKm !== null ? `${formatNumber(v.mileageKm)} km` : '–'],
  ...masterData(v),
];
