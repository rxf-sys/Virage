import { formatDate, formatNumber, kwToPs } from './format';
import type { Vehicle } from './types';

/** Master data rows shown on the vehicle page and in the dossier. */
export function vehicleFacts(v: Vehicle): [string, string][] {
  return [
    ['Leistung', v.powerKw ? `${v.powerKw} kW · ${kwToPs(v.powerKw)} PS` : '–'],
    ['Kilometerstand', v.mileageKm !== null ? `${formatNumber(v.mileageKm)} km` : '–'],
    ['Erstzulassung', formatDate(v.firstRegistration)],
    ['Kennzeichen', v.licensePlate ?? '–'],
    ['FIN', v.vin ?? '–'],
    ['HSN / TSN', v.hsn || v.tsn ? `${v.hsn ?? '–'} / ${v.tsn ?? '–'}` : '–'],
    ['Motor', v.engineCode ?? '–'],
    ['Getriebe', v.gearbox ?? '–'],
    ['Farbe', [v.colorName, v.colorCode].filter(Boolean).join(' · ') || '–'],
    ['Leergewicht', v.weightKg !== null ? `${formatNumber(v.weightKg)} kg` : '–'],
  ];
}
