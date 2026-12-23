import type { GaugeStyle } from '../types';

export const GAUGE_STYLE_LABELS: Record<GaugeStyle, string> = { dial: 'Rundinstrument', bar: 'Balken', number: 'Nur Zahl' };

/** Control units that answer at the addresses of OBD-II. */
export const HEADERS = [
  ['', 'Alle'],
  ['7E0', 'Motor (7E0)'],
  ['7E1', 'Getriebe (7E1)'],
  ...['7E2', '7E3', '7E4', '7E5', '7E6', '7E7'].map((address) => [address, address] as const),
] as const satisfies readonly (readonly [string, string])[];
