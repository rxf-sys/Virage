import { describe, expect, it } from 'vitest';
import { bodyOf, carSize } from './bodies';

const car = (model: string, variant: string | null = null, more: { bodyType?: 'estate' | null; lengthMm?: number | null } = {}) => ({
  model,
  variant,
  bodyType: null,
  lengthMm: null,
  ...more,
});

describe('bodyOf', () => {
  it('takes what the owner chose, whatever the name says', () => {
    expect(bodyOf(car('Golf VII Cabriolet', null, { bodyType: 'estate' }))).toBe('estate');
  });

  it.each([
    ['Golf VII', 'Variant R', 'estate'],
    ['A4', 'Avant 2.0 TDI', 'estate'],
    ['3er', '330d Touring', 'estate'],
    ['Focus', 'Turnier', 'estate'],
    ['Astra', 'Sports Tourer', 'estate'],
    ['2er', 'Active Tourer', 'mpv'],
    ['Touran', null, 'mpv'],
    ['Audi TT', 'Roadster', 'convertible'],
    ['MX-5', 'ND', 'convertible'],
    ['911', 'Cabriolet', 'convertible'],
    ['E 220', 'Coupé Avantgarde', 'coupe'],
    ['A3', 'Limousine', 'saloon'],
    ['Tiguan', '2.0 TSI', 'suv'],
    ['Q5', null, 'suv'],
    ['Caddy', '2.0 TDI', 'van'],
    ['T6', 'Transporter', 'van'],
    ['Amarok', 'V6', 'pickup'],
  ])('knows %s %s as %s', (model, variant, body) => {
    expect(bodyOf(car(model, variant))).toBe(body);
  });

  it.each([
    ['Golf VII', 'GTI Performance'],
    ['S3', '8V Sportback'],
    ['C 200', 'Avantgarde'],
    ['Polo', null],
  ])('takes a hatchback for %s %s', (model, variant) => {
    expect(bodyOf(car(model, variant))).toBe('hatchback');
  });
});

describe('carSize', () => {
  it('has the length the owner entered, else the one of a typical car with that body', () => {
    expect(carSize(car('Golf VII', null, { lengthMm: 4255 }))).toMatchObject({ body: 'hatchback', length: 4255 });
    expect(carSize(car('Golf VII'))).toEqual({ body: 'hatchback', length: 4268, height: 1442 });
    expect(carSize(car('Caddy'))).toMatchObject({ body: 'van', length: 4408 });
  });

  it('leaves the height of a body as it is, because short cars are not lower', () => {
    expect(carSize(car('500', null, { lengthMm: 3570 }))).toEqual({ body: 'hatchback', length: 3570, height: carSize(car('Golf')).height });
  });
});
