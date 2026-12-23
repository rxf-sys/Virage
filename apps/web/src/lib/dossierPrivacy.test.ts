import { describe, expect, it } from 'vitest';
import { makePart, makeVehicle } from '../test/mockApi';
import { hideInDossier } from './dossierPrivacy';
import type { Dossier } from './queries';

const VIN = 'WVWZZZAUZHW123456';
const file = { id: 'b-gt-123', vehicleId: 'v1', kind: 'document', originalName: 'Schein_B-GT_123.pdf', url: '/api/files/b-gt-123' };
const dossier = {
  vehicle: makeVehicle({ licensePlate: 'B-GT 123', vin: VIN, notes: `Früher bgt123, jetzt B GT 1234, FIN ${VIN.toLowerCase()}.` }),
  parts: [makePart({ name: 'Halter für B-GT 123' })],
  files: [file],
} as unknown as Dossier;

describe('hideInDossier', () => {
  it('takes the plate out of every text, but not out of ids', () => {
    const shown = hideInDossier(dossier, { hidePlate: true, hideVin: false });
    expect(shown.vehicle).toMatchObject({ licensePlate: null, vin: VIN, notes: `Früher •••, jetzt B GT 1234, FIN ${VIN.toLowerCase()}.` });
    expect(shown.parts[0]!.name).toBe('Halter für •••');
    expect(shown.files[0]).toMatchObject({ id: 'b-gt-123', url: '/api/files/b-gt-123', originalName: 'Schein_B-GT_123.pdf'.replace('B-GT_123', '•••') });
  });

  it('hides the VIN on its own, and nothing without a choice', () => {
    const shown = hideInDossier(dossier, { hidePlate: false, hideVin: true });
    expect(shown.vehicle).toMatchObject({ licensePlate: 'B-GT 123', vin: null, notes: 'Früher bgt123, jetzt B GT 1234, FIN •••.' });
    expect(hideInDossier(dossier, { hidePlate: false, hideVin: false })).toBe(dossier);
  });

  it('copes with a vehicle without a plate', () => {
    const plain = { ...dossier, vehicle: makeVehicle({ licensePlate: null, vin: null }) };
    expect(hideInDossier(plain, { hidePlate: true, hideVin: true })).toBe(plain);
  });
});
