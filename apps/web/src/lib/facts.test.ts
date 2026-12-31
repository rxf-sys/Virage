import { describe, expect, it } from 'vitest';
import { makeVehicle } from '../test/mockApi';
import { masterData } from './facts';

const body = (patch: Parameters<typeof makeVehicle>[0]) => Object.fromEntries(masterData(makeVehicle(patch))).Karosserie;

describe('masterData', () => {
  it('shows body type and length as far as they are known', () => {
    expect(body({ bodyType: 'hatchback', lengthMm: 4268 })).toBe('Schrägheck · 4.268 mm');
    expect(body({ bodyType: 'saloon' })).toBe('Limousine');
    expect(body({ lengthMm: 4268 })).toBe('4.268 mm');
    expect(body({})).toBe('–');
  });
});
