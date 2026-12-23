import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAutoScan } from './autoScan.js';

const fixture = (name: string) => readFileSync(new URL(`./test/fixtures/${name}`, import.meta.url), 'utf8');

describe('parseAutoScan', () => {
  it('reads date, mileage and the control units of an English scan', () => {
    const scan = parseAutoScan(fixture('autoscan-en.txt'));
    expect(scan).toMatchObject({ scannedAt: '2026-06-06T10:12:33', mileageKm: 70_120 });
    expect(scan.units.map((u) => u.address)).toEqual(['01', '02', '09', '5F']);
    expect(scan.units[0]).toEqual({
      address: '01', name: 'Engine (J623-CHHB)', partNumber: '5G0 906 259 L', component: 'R4 2.0l TFSI H13 0004', coding: '0125001A18270A080000', subsystems: [],
    });
    expect(scan.units[2]).toMatchObject({ coding: '01000003111001086E40020C1E0000000000' });
    expect(scan.units[2]!.subsystems).toEqual([
      { number: 1, partNumber: '5G1 955 119 A', component: 'WWS_VW370___ 043 0705', coding: '039D9D' },
      { number: 2, partNumber: '5Q0 955 547 B', component: 'G397_RLFSS H03 0106', coding: '02806D' },
    ]);
    expect(scan.units[3]).toEqual({ address: '5F', name: 'Information Electr. (J794)', partNumber: null, component: null, coding: null, subsystems: [] });
  });

  it('reads a German scan with Windows line ends', () => {
    const scan = parseAutoScan(fixture('autoscan-de.txt').replaceAll('\n', '\r\n'));
    expect(scan).toMatchObject({ scannedAt: '2026-12-15T17:54:25', mileageKm: 74_240 });
    expect(scan.units.map((u) => u.name)).toEqual(['Motorelektronik (J623-CHHB)', 'Getriebe (J743)', 'Zentralelektrik (J519)', 'Informationselektronik (J794)']);
    expect(scan.units[2]!.subsystems).toEqual([{ number: 1, partNumber: '5G1 955 119 A', component: 'WWS_VW370___ 043 0705', coding: '039DDD' }]);
  });

  it('understands the form of older cars', () => {
    const [unit] = parseAutoScan('Address 03: ABS Brakes        Labels: 1K0-907-379-MK60.lbl\n   Part No: 1K0 907 379 AC\n   Component and/or Version: ESP FRONT MK60      0101  \n   Coding: 0021122').units;
    expect(unit).toMatchObject({ name: 'ABS Brakes', partNumber: '1K0 907 379 AC', component: 'ESP FRONT MK60 0101', coding: '0021122' });
  });

  it('finds nothing in other texts', () => {
    expect(parseAutoScan('Marker,TIME,Engine speed')).toEqual({ scannedAt: null, mileageKm: null, units: [] });
    expect(parseAutoScan('')).toEqual({ scannedAt: null, mileageKm: null, units: [] });
  });
});
