import { compileFormula, type CustomPid } from '../types';

/** OBD-II mode 01 PIDs (SAE J1979) that are useful live and widely supported by VW group engines. */

export interface PidDefinition {
  /** Two digits of the PID, or the id of an own value. */
  pid: string;
  name: string;
  unit: string;
  /** Number of data bytes in the response. */
  bytes: number;
  decode: (b: number[]) => number;
  /** Range for gauges. */
  min: number;
  max: number;
  /** What an own value is asked with, instead of service 01 and the PID. */
  request?: string;
  /** CAN address of the control unit to ask; all of them without one. */
  header?: string;
}

const a = (b: number[]) => b[0]!;
const ab = (b: number[]) => b[0]! * 256 + b[1]!;

export const PIDS: PidDefinition[] = [
  { pid: '0C', name: 'Drehzahl', unit: '1/min', bytes: 2, decode: (b) => ab(b) / 4, min: 0, max: 7500 },
  { pid: '0D', name: 'Geschwindigkeit', unit: 'km/h', bytes: 1, decode: a, min: 0, max: 260 },
  { pid: '05', name: 'Kühlmitteltemperatur', unit: '°C', bytes: 1, decode: (b) => a(b) - 40, min: -40, max: 130 },
  { pid: '0F', name: 'Ansauglufttemperatur', unit: '°C', bytes: 1, decode: (b) => a(b) - 40, min: -40, max: 80 },
  { pid: '0B', name: 'Saugrohrdruck', unit: 'kPa', bytes: 1, decode: a, min: 0, max: 255 },
  { pid: '04', name: 'Motorlast', unit: '%', bytes: 1, decode: (b) => (a(b) * 100) / 255, min: 0, max: 100 },
  { pid: '11', name: 'Drosselklappe', unit: '%', bytes: 1, decode: (b) => (a(b) * 100) / 255, min: 0, max: 100 },
  { pid: '10', name: 'Luftmasse', unit: 'g/s', bytes: 2, decode: (b) => ab(b) / 100, min: 0, max: 300 },
  { pid: '0E', name: 'Zündzeitpunkt', unit: '°', bytes: 1, decode: (b) => a(b) / 2 - 64, min: -20, max: 40 },
  { pid: '42', name: 'Bordspannung', unit: 'V', bytes: 2, decode: (b) => ab(b) / 1000, min: 10, max: 16 },
  { pid: '5C', name: 'Öltemperatur', unit: '°C', bytes: 1, decode: (b) => a(b) - 40, min: -40, max: 150 },
];

export const PID_BY_CODE = new Map(PIDS.map((p) => [p.pid, p]));

/** An own value as the adapter code reads it; undefined with a formula nobody can read. */
export function customDefinition({ id, name, unit, request, header, formula, min, max }: CustomPid): PidDefinition | undefined {
  const compiled = compileFormula(formula);
  return compiled ? { pid: id, name, unit, min, max, request, header: header ?? undefined, bytes: compiled.bytes, decode: compiled.evaluate } : undefined;
}

/** PIDs shown before the supported list is known. */
export const DEFAULT_PIDS = ['0C', '0D', '05', '0B'];
