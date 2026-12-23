import type { MonitorTest } from '../types';

/** Scaling and unit by "unit and scaling ID" of SAE J1979; numbers from 0x80 on are signed. */
const UNITS: Record<number, [scale: number, unit: string, offset?: number]> = {
  0x01: [1, ''], 0x02: [0.1, ''], 0x03: [0.01, ''], 0x04: [0.001, ''], 0x05: [0.0000305, ''], 0x06: [0.000305, ''],
  0x07: [0.25, '1/min'], 0x08: [0.01, 'km/h'], 0x09: [1, 'km/h'],
  0x0a: [0.122, 'mV'], 0x0b: [0.001, 'V'], 0x0c: [0.01, 'V'], 0x0d: [0.00390625, 'mA'], 0x0e: [0.001, 'A'], 0x0f: [0.01, 'A'],
  0x10: [1, 'ms'], 0x11: [100, 'ms'], 0x12: [1, 's'], 0x13: [1, 'mΩ'], 0x14: [1, 'Ω'], 0x15: [1, 'kΩ'], 0x16: [0.1, '°C', -40],
  0x17: [0.01, 'kPa'], 0x18: [0.0117, 'kPa'], 0x19: [0.079, 'kPa'], 0x1a: [1, 'kPa'], 0x1b: [10, 'kPa'],
  0x1c: [0.01, '°'], 0x1d: [0.5, '°'], 0x1e: [0.0000305, 'λ'], 0x1f: [0.05, ''], 0x20: [0.00390625, ''],
  0x21: [1, 'mHz'], 0x22: [1, 'Hz'], 0x23: [1, 'kHz'], 0x24: [1, ''], 0x25: [1, 'km'], 0x26: [0.1, 'mV/ms'],
  0x27: [0.01, 'g/s'], 0x28: [1, 'g/s'], 0x29: [0.25, 'Pa/s'], 0x2a: [0.001, 'kg/h'], 0x2b: [1, ''], 0x2c: [0.01, 'g'], 0x2d: [0.01, 'mg'],
  0x2f: [0.01, '%'], 0x30: [0.001526, '%'], 0x31: [0.001, 'l'], 0x33: [0.00024414, 'λ'], 0x34: [1, 'min'], 0x35: [10, 'ms'],
  0x36: [0.01, 'g'], 0x37: [0.1, 'g'], 0x38: [1, 'g'], 0x39: [0.01, '%', -327.68],
  0x81: [1, ''], 0x82: [0.1, ''], 0x83: [0.01, ''], 0x84: [0.001, ''], 0x85: [0.0000305, ''], 0x86: [0.000305, ''],
  0x8a: [0.122, 'mV'], 0x8b: [0.001, 'V'], 0x8c: [0.01, 'V'], 0x8d: [0.00390625, 'mA'], 0x8e: [0.001, 'A'], 0x90: [1, 'ms'], 0x96: [0.1, '°C'],
  0x99: [0.1, 'kPa'], 0x9c: [0.01, '°'], 0x9d: [0.5, '°'], 0xa8: [1, 'g/s'], 0xa9: [0.25, 'Pa/s'], 0xad: [0.01, 'mg'], 0xae: [0.1, 'mg'],
  0xaf: [0.01, '%'], 0xb0: [0.003052, '%'], 0xb1: [2, 'mV/s'], 0xfc: [0.01, 'kPa'], 0xfd: [0.001, 'kPa'], 0xfe: [0.25, 'Pa'],
};

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const sensor = (index: number) => `Bank ${Math.floor(index / 4) + 1} Sensor ${(index % 4) + 1}`;

/** Monitors by number: the first and last of a kind and the name of each. */
const MONITORS: [from: number, to: number, name: (index: number) => string][] = [
  [0x01, 0x10, (i) => `Lambdasonde ${sensor(i)}`],
  [0x21, 0x24, (i) => `Katalysator Bank ${i + 1}`],
  [0x31, 0x34, (i) => `Abgasrückführung Bank ${i + 1}`],
  [0x35, 0x38, (i) => `Nockenwellenverstellung Bank ${i + 1}`],
  [0x39, 0x3c, (i) => `Tankentlüftung, ${['Tankdeckel', 'großes Leck', 'kleines Leck', 'sehr kleines Leck'][i]}`],
  [0x3d, 0x3d, () => 'Tankentlüftung, Spülmenge'],
  [0x41, 0x50, (i) => `Lambdasondenheizung ${sensor(i)}`],
  [0x61, 0x64, (i) => `Beheizter Katalysator Bank ${i + 1}`],
  [0x71, 0x74, (i) => `Sekundärluft ${i + 1}`],
  [0x81, 0x84, (i) => `Kraftstoffsystem Bank ${i + 1}`],
  [0x85, 0x86, (i) => `Ladedruckregelung Bank ${i + 1}`],
  [0x90, 0x91, (i) => `NOx-Speicherkatalysator Bank ${i + 1}`],
  [0x98, 0x99, (i) => `NOx-Katalysator Bank ${i + 1}`],
  [0xa1, 0xa1, () => 'Fehlzündungen gesamt'],
  [0xa2, 0xad, (i) => `Fehlzündungen Zylinder ${i + 1}`],
];

/** Tests with the same meaning in every car; the others are numbered by the manufacturer. */
const MISFIRE_TESTS: Record<number, string> = { 0x0b: 'Mittel der letzten 10 Fahrten', 0x0c: 'Diese oder die letzte Fahrt' };

const numberFormat = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 4, useGrouping: false });

export interface MonitorTestInfo {
  monitor: string;
  test: string;
  value: string;
  limits: string;
  /** Open: has not run since the codes were cleared. */
  result: 'passed' | 'failed' | 'open';
}

export function describeMonitorTest({ monitor, test, unit: unitId, value, min, max }: MonitorTest): MonitorTestInfo {
  const known = MONITORS.find(([from, to]) => monitor >= from && monitor <= to);
  const signed = unitId >= 0x80;
  const number = (raw: number) => (signed && raw >= 0x8000 ? raw - 0x10000 : raw);
  const [scale, unit, offset = 0] = UNITS[unitId] ?? [1, ''];
  const format = (raw: number) => numberFormat.format(number(raw) * scale + offset);
  const withUnit = (text: string) => (unit ? `${text} ${unit}` : text);
  const hasMin = min !== (signed ? 0x8000 : 0);
  const hasMax = max !== (signed ? 0x7fff : 0xffff);

  const limits = hasMin && hasMax ? `${format(min)} bis ${format(max)}` : hasMin ? `mindestens ${format(min)}` : hasMax && `höchstens ${format(max)}`;

  return {
    monitor: known ? known[2](monitor - known[0]) : `Prüfung ${hex(monitor)}`,
    test: (monitor >= 0xa1 && monitor <= 0xad && MISFIRE_TESTS[test]) || `Test ${hex(test)}`,
    value: withUnit(format(value)),
    limits: limits ? withUnit(limits) : 'ohne Grenze',
    result: value === 0 && min === 0 && max === 0 ? 'open' : number(value) >= number(min) && number(value) <= number(max) ? 'passed' : 'failed',
  };
}
