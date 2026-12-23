import { describe, expect, it } from 'vitest';
import { vehicleTax } from './tax.js';

const TODAY = '2026-12-23';
type Car = Parameters<typeof vehicleTax>[0];
const tax = (fuelType: Car['fuelType'], firstRegistration: string | null, displacementCcm: number | null, co2GPerKm: number | null) =>
  vehicleTax({ fuelType, firstRegistration, displacementCcm, co2GPerKm }, TODAY);
const taxed = (euros: number) => ({ status: 'taxed', cents: euros * 100 });

describe('vehicleTax', () => {
  it('matches the examples of the ADAC for a diesel with 1,496 cm³ and 130 g/km', () => {
    expect(tax('diesel', '2020-12-31', 1496, 130)).toEqual(taxed(212));
    expect(tax('diesel', '2021-01-01', 1496, 130)).toEqual(taxed(215));
  });

  it('leaves out as much CO₂ as was free at the first registration', () => {
    // 20 × 2 € for 1,984 cm³ and 2 € per gram above the limit.
    expect(tax('petrol', '2011-12-31', 1984, 139)).toEqual(taxed(40 + 19 * 2));
    expect(tax('petrol', '2012-01-01', 1984, 139)).toEqual(taxed(40 + 29 * 2));
    expect(tax('petrol', '2014-01-01', 1984, 139)).toEqual(taxed(40 + 44 * 2));
    expect(tax('petrol', '2014-01-01', 998, 90)).toEqual(taxed(20));
  });

  it('adds up all bands from 2021 on', () => {
    // 20 g each at 2.00, 2.20, 2.50, 2.90 and 3.40 €, then 5 g at 4.00 €.
    expect(tax('petrol', '2022-05-01', 2000, 200)).toEqual(taxed(40 + 40 + 44 + 50 + 58 + 68 + 20));
  });

  it('knows how long an electric car is exempt', () => {
    expect(tax('electric', '2020-03-01', null, null)).toEqual({ status: 'exempt', until: '2030-02-28' });
    expect(tax('electric', '2027-06-15', null, null)).toEqual({ status: 'exempt', until: '2035-12-31' });
    expect(tax('electric', '2014-03-01', null, null)).toEqual({ status: 'unsupported' });
  });

  it('says what is missing, and leaves cars from before July 2009 to the tax notice', () => {
    expect(tax(null, '2019-04-12', 1984, null)).toEqual({ status: 'incomplete', missing: ['fuelType', 'co2GPerKm'] });
    expect(tax('electric', null, null, null)).toEqual({ status: 'incomplete', missing: ['firstRegistration'] });
    expect(tax('petrol', '2009-06-30', 1984, 190)).toEqual({ status: 'unsupported' });
  });
});
