import { describe, expect, it } from 'vitest';
import { emptyForm, formToInput, type FormValues } from './vehicleForm';

const form = (patch: Partial<FormValues>): FormValues => ({ ...emptyForm(), make: 'VW', model: 'Golf', ...patch });

describe('formToInput', () => {
  it('requires make and model', () => {
    const { input, errors } = formToInput(emptyForm());
    expect(input).toBeUndefined();
    expect(errors).toHaveProperty('make');
    expect(errors).toHaveProperty('model');
  });

  it('turns blank optional fields into null', () => {
    const { input } = formToInput(form({ variant: '  ' }));
    expect(input).toMatchObject({ make: 'VW', model: 'Golf', variant: null, mileageKm: null });
  });

  it('upper-cases a valid VIN and rejects invalid ones', () => {
    expect(formToInput(form({ vin: 'wvwzzzauzhw123456' })).input?.vin).toBe('WVWZZZAUZHW123456');
    expect(formToInput(form({ vin: 'WVWZZZAUZHW12345O' })).errors).toHaveProperty('vin');
    expect(formToInput(form({ vin: 'SHORT' })).errors).toHaveProperty('vin');
  });

  it('validates HSN and TSN', () => {
    expect(formToInput(form({ hsn: '06A3' })).errors).toHaveProperty('hsn');
    expect(formToInput(form({ tsn: 'B' })).errors).toHaveProperty('tsn');
    expect(formToInput(form({ hsn: '0603', tsn: 'BHG' })).input).toMatchObject({ hsn: '0603', tsn: 'BHG' });
  });

  it('parses numbers with German thousands separators and checks ranges', () => {
    expect(formToInput(form({ mileageKm: '98.420' })).input?.mileageKm).toBe(98420);
    expect(formToInput(form({ mileageKm: '-5' })).errors).toHaveProperty('mileageKm');
    expect(formToInput(form({ powerKw: '169,5' })).errors).toHaveProperty('powerKw');
  });

  it('takes the body type of the choice and the length in millimetres', () => {
    expect(formToInput(form({})).input).toMatchObject({ bodyType: null, lengthMm: null });
    expect(formToInput(form({ bodyType: 'estate', lengthMm: '4.567' })).input).toMatchObject({ bodyType: 'estate', lengthMm: 4567 });
    expect(formToInput(form({ lengthMm: '457' })).errors.lengthMm).toContain('2.000');
  });
});
