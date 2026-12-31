import { describe, expect, it } from 'vitest';
import { estimateFields, partUpdate, recordingCreate, vehicleCreate, vehicleUpdate, wishCreate } from './inputs.js';

describe('inputs', () => {
  it('trims text, turns blank text into null and upper-cases identifiers', () => {
    expect(vehicleCreate.parse({ make: ' VW ', model: 'Golf', variant: '  ', vin: 'wvwzzz1kz7w000001', licensePlate: 'b-vw 1' })).toEqual({
      make: 'VW',
      model: 'Golf',
      variant: null,
      vin: 'WVWZZZ1KZ7W000001',
      licensePlate: 'B-VW 1',
    });
  });

  it('needs the required fields with content', () => {
    expect(vehicleCreate.safeParse({ make: 'VW' }).success).toBe(false);
    expect(vehicleCreate.safeParse({ make: '  ', model: 'Golf' }).success).toBe(false);
  });

  it('leaves out fields an update does not mention and rejects an empty one', () => {
    expect(vehicleUpdate.parse({ mileageKm: 5, unknown: 1 })).toEqual({ mileageKm: 5 });
    expect(partUpdate.parse({ name: 'Downpipe', notes: null })).toEqual({ name: 'Downpipe', notes: null });
    expect(vehicleUpdate.safeParse({}).success).toBe(false);
    expect(vehicleUpdate.safeParse({ unknown: 1 }).success).toBe(false);
  });

  it('rejects impossible values', () => {
    expect(vehicleUpdate.safeParse({ vin: 'WVWZZZ1KZ7W00000O' }).success).toBe(false);
    expect(vehicleUpdate.safeParse({ firstRegistration: '2015-02-30' }).success).toBe(false);
    expect(vehicleUpdate.safeParse({ powerKw: 169.5 }).success).toBe(false);
    expect(wishCreate.safeParse({ name: 'Felgen', url: 'javascript:alert(1)' }).success).toBe(false);
  });

  it('takes a known body type and a length in millimetres', () => {
    expect(vehicleUpdate.parse({ bodyType: 'estate', lengthMm: 4567 })).toEqual({ bodyType: 'estate', lengthMm: 4567 });
    expect(vehicleUpdate.parse({ bodyType: null, lengthMm: null })).toEqual({ bodyType: null, lengthMm: null });
    expect(vehicleUpdate.safeParse({ bodyType: 'Kombi' }).success).toBe(false);
    expect(vehicleUpdate.safeParse({ lengthMm: 457 }).success, 'centimetres').toBe(false);
    expect(vehicleUpdate.safeParse({ lengthMm: 45_670 }).success).toBe(false);
  });

  it('fills in what an estimate leaves open', () => {
    expect(estimateFields.parse({ date: '2026-01-01', valueCents: 1 })).toEqual({
      date: '2026-01-01',
      valueCents: 1,
      source: null,
      notes: null,
    });
  });

  it('wants one series per channel with as many values as times', () => {
    const recording = { title: 'Live', recordedAt: '2026-01-01T10:00:00', source: 'ELM', channels: [{ name: 'RPM', unit: null }] };
    expect(
      recordingCreate.safeParse({
        ...recording,
        series: [
          [
            [0, 1],
            [800, 900],
          ],
        ],
      }).success,
    ).toBe(true);
    expect(recordingCreate.safeParse({ ...recording, series: [] }).success).toBe(false);
    expect(recordingCreate.safeParse({ ...recording, series: [[[0, 1], [800]]] }).success).toBe(false);
  });
});
