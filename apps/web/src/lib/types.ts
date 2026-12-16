/** Mirrors the server's JSON shapes (apps/server/src/routes). */

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  variant: string | null;
  vin: string | null;
  hsn: string | null;
  tsn: string | null;
  firstRegistration: string | null;
  engineCode: string | null;
  gearbox: string | null;
  colorName: string | null;
  colorCode: string | null;
  powerKw: number | null;
  weightKg: number | null;
  licensePlate: string | null;
  mileageKm: number | null;
  notes: string | null;
  coverFileId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type VehicleInput = Omit<Vehicle, 'id' | 'coverFileId' | 'createdAt' | 'updatedAt'>;

export const DOCUMENT_CATEGORIES = ['registration', 'approval', 'invoice', 'inspection', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  registration: 'Fahrzeugpapiere',
  approval: 'Gutachten & ABE',
  invoice: 'Rechnungen',
  inspection: 'HU & Prüfberichte',
  other: 'Sonstiges',
};

export interface StoredFile {
  id: string;
  vehicleId: string;
  kind: 'photo' | 'document';
  category: DocumentCategory | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
}
