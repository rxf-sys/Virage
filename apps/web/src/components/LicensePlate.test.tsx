import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sealColor } from '../lib/plate';
import { LicensePlate } from './LicensePlate';

afterEach(cleanup);

describe('LicensePlate', () => {
  it('has a seal in the colour of the year of the next inspection', () => {
    render(<LicensePlate plate="M-VG 245" inspection="2028-04-30" />);
    const plate = screen.getByRole('img', { name: 'Kennzeichen M-VG 245' });
    expect(plate.title).toBe('HU bis 04/2028');
    expect(plate.textContent).toBe('MVG 245');
    expect((plate.querySelector('.plate__seal') as HTMLElement).style.getPropertyValue('--seal')).toBe(sealColor(2028));
  });

  it('has a seal without colour as long as the inspection is unknown', () => {
    render(<LicensePlate plate="M-VG 245" />);
    const plate = screen.getByRole('img', { name: 'Kennzeichen M-VG 245' });
    expect(plate.title).toBe('');
    expect((plate.querySelector('.plate__seal') as HTMLElement).style.getPropertyValue('--seal')).toBe('');
  });

  it('has none on plates of other countries', () => {
    render(<LicensePlate plate="W 12345 X" inspection="2028-04-30" />);
    const plate = screen.getByRole('img', { name: 'Kennzeichen W 12345 X' });
    expect(plate.textContent).toBe('W 12345 X');
    expect(plate.querySelector('.plate__seal')).toBeNull();
  });
});
