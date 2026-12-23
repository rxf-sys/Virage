import type { FreezeFrame, MonitorTest, Readiness } from '../types';
import { decodeDtc, parseDtcReply, parseMonitorStatus } from './dtc';
import { cleanReply, type Elm327, parseMode01, parseReply, parseSupported } from './elm327';
import { type PidDefinition, PIDS } from './pids';

type Adapter = Pick<Elm327, 'command'>;

const hexByte = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

const CONTINUOUS_MONITORS = ['misfire', 'fuel', 'components'];
const SPARK_MONITORS = ['catalyst', 'heatedCatalyst', 'evaporative', 'secondaryAir', 'particulateFilter', 'oxygenSensor', 'oxygenSensorHeater', 'egrVvt'];
const COMPRESSION_MONITORS = ['nmhcCatalyst', 'noxCatalyst', null, 'boostPressure', null, 'exhaustGasSensor', 'particulateFilter', 'egrVvt'];

export const MONITOR_LABELS: Record<string, string> = {
  misfire: 'Fehlzündungen',
  fuel: 'Kraftstoffsystem',
  components: 'Bauteile',
  catalyst: 'Katalysator',
  heatedCatalyst: 'Beheizter Katalysator',
  evaporative: 'Tankentlüftung',
  secondaryAir: 'Sekundärluft',
  particulateFilter: 'Partikelfilter',
  oxygenSensor: 'Lambdasonden',
  oxygenSensorHeater: 'Lambdasondenheizung',
  egrVvt: 'Abgasrückführung und Nockenwellenverstellung',
  nmhcCatalyst: 'Oxidationskatalysator',
  noxCatalyst: 'NOx-Katalysator',
  boostPressure: 'Ladedruck',
  exhaustGasSensor: 'Abgassensoren',
};

/** Mode 01 PID 01, bytes B to D: which self tests exist and which still have to run. */
export function parseReadiness(bytes: number[] | null): Readiness | null {
  if (!bytes || bytes.length < 4) return null;
  const [, b, supported, open] = bytes as [number, number, number, number];
  const compression = (b & 0x08) !== 0;
  const monitors = CONTINUOUS_MONITORS.flatMap((id, bit) => (b & (1 << bit) ? [{ id, complete: (b & (0x10 << bit)) === 0 }] : []));
  (compression ? COMPRESSION_MONITORS : SPARK_MONITORS).forEach((id, bit) => {
    if (id !== null && supported & (1 << bit)) monitors.push({ id, complete: (open & (1 << bit)) === 0 });
  });
  return { engine: compression ? 'compression' : 'spark', monitors };
}

const trim = (b: number[]) => (b[0]! * 100) / 128 - 100;

/** What can be read from a freeze frame: the live values and how far the mixture was corrected. */
const FRAME_PIDS: PidDefinition[] = [
  ...PIDS,
  { pid: '06', name: 'Gemischkorrektur kurz', unit: '%', bytes: 1, decode: trim, min: -100, max: 100 },
  { pid: '07', name: 'Gemischkorrektur lang', unit: '%', bytes: 1, decode: trim, min: -100, max: 100 },
];
export const FRAME_PID_BY_CODE = new Map(FRAME_PIDS.map((p) => [p.pid, p]));

/** Reads a chain of "supported" bitmaps, 32 numbers each; the last bit says whether there is another one. */
async function readSupported(request: (base: string) => Promise<number[] | null>): Promise<string[]> {
  const supported: string[] = [];
  for (let base = 0; base < 0x100; base += 0x20) {
    const bytes = await request(hexByte(base));
    if (!bytes) break;
    supported.push(...parseSupported(base, bytes));
    if (supported.at(-1) !== hexByte(base + 0x20)) break;
  }
  return supported;
}

/** Mode 02, frame 0: the values stored with the first fault code. */
export async function readFreezeFrame(elm: Adapter): Promise<FreezeFrame | null> {
  const read = async (pid: string) => parseReply(await elm.command(`02${pid}00`), `42${pid}00`);
  const [a = 0, b = 0] = (await read('02')) ?? [];
  const code = decodeDtc(a, b);
  if (!code) return null;
  const supported = await readSupported(read);
  const values: FreezeFrame['values'] = [];
  for (const { pid, bytes, decode } of FRAME_PIDS.filter((p) => supported.includes(p.pid))) {
    const data = await read(pid);
    if (data && data.length >= bytes) values.push({ pid, value: Math.round(decode(data) * 100) / 100 });
  }
  return { code, values };
}

/**
 * Bytes of a reply that may span several frames, printed as "00A", "0:4621…", "1:…". Null if frames are missing or
 * those of two control units are mixed up, which cannot be told apart without headers.
 */
export function parseFrames(raw: string, service: string): number[] | null {
  const lines = cleanReply(raw).map((line) => line.replace(/\s/g, '').toUpperCase());
  const frames = lines.map((line) => /^([0-9A-F]):((?:[0-9A-F]{2})+)$/.exec(line)).filter((match) => match !== null);
  if (frames.length === 0) return parseReply(raw, service);
  const lengths = lines.filter((line) => /^[0-9A-F]{3}$/.test(line)).map((line) => parseInt(line, 16));
  if (lengths.length !== 1 || frames.some((frame, i) => parseInt(frame[1]!, 16) !== i % 16)) return null;
  const hex = frames.map((frame) => frame[2]).join('');
  if (hex.length < lengths[0]! * 2 || !hex.startsWith(service)) return null;
  const bytes = hex.slice(service.length, lengths[0]! * 2).match(/../g) ?? [];
  return bytes.map((byte) => parseInt(byte, 16));
}

const TEST_BYTES = 9;

/** Tests in a mode 06 reply after the service byte: monitor, test, unit and three 16-bit numbers. */
export function parseMonitorTests(bytes: number[]): MonitorTest[] {
  const tests: MonitorTest[] = [];
  for (let i = 0; i + TEST_BYTES <= bytes.length; i += TEST_BYTES) {
    const [monitor, test, unit, ...words] = bytes.slice(i, i + TEST_BYTES) as [number, number, number, ...number[]];
    const word = (at: number) => words[at]! * 256 + words[at + 1]!;
    tests.push({ monitor, test, unit, value: word(0), min: word(2), max: word(4) });
  }
  return tests;
}

/** Protocols 6 to 9 are CAN (ISO 15765-4). Before, every manufacturer had its own form of mode 06. */
const CAN_PROTOCOL = /^A?[6-9]$/;

/** Mode 06: measured values and limits of the self tests. */
export async function readMonitorTests(elm: Adapter): Promise<MonitorTest[] | null> {
  const protocol = cleanReply(await elm.command('ATDPN')).at(-1) ?? '';
  if (!CAN_PROTOCOL.test(protocol)) return null;
  const supported = await readSupported(async (base) => parseReply(await elm.command(`06${base}`), `46${base}`));
  if (supported.length === 0) return null;
  const tests: MonitorTest[] = [];
  // Every 32nd number is the next bitmap, not a monitor.
  for (const monitor of supported.filter((id) => parseInt(id, 16) % 0x20 !== 0)) {
    tests.push(...parseMonitorTests(parseFrames(await elm.command(`06${monitor}`), '46') ?? []));
  }
  return tests;
}

export interface FaultReport {
  milOn: boolean | null;
  stored: string[];
  pending: string[];
  /** Null for what the car or the adapter does not answer. */
  readiness: Readiness | null;
  freezeFrame: FreezeFrame | null;
  monitorTests: MonitorTest[] | null;
}

/** Reads the engine control unit's fault memory: check engine light, codes, self tests and the values stored with a code. */
export async function readFaults(elm: Adapter): Promise<FaultReport> {
  const statusBytes = parseMode01(await elm.command('0101'), '01');
  const stored = parseDtcReply(await elm.command('03'), '43');
  const pending = parseDtcReply(await elm.command('07'), '47');
  return {
    milOn: parseMonitorStatus(statusBytes)?.milOn ?? null,
    stored,
    pending,
    readiness: parseReadiness(statusBytes),
    freezeFrame: await readFreezeFrame(elm),
    monitorTests: await readMonitorTests(elm),
  };
}
