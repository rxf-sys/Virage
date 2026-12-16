import { cleanReply, type Elm327, ObdError, parseMode01 } from './elm327';

/** Replies without fault codes or without an answering control unit. */
const NO_DATA = /NO DATA|UNABLE TO CONNECT|CAN ERROR|BUS INIT|STOPPED|\?/;

const SYSTEMS = ['P', 'C', 'B', 'U'] as const;

/** Two raw bytes to a code such as "P0301"; null for the 0000 padding. */
export function decodeDtc(a: number, b: number): string | null {
  if (a === 0 && b === 0) return null;
  const system = SYSTEMS[a >> 6];
  const first = (a >> 4) & 0x3;
  const rest = ((a & 0x0f) << 8) | b;
  return `${system}${first}${rest.toString(16).toUpperCase().padStart(3, '0')}`;
}

/** Data bytes of every frame answering `service` (0x43, 0x47, 0x4A), one array per ECU line. */
function responseFrames(raw: string, service: string): number[][] {
  const lines = cleanReply(raw);
  if (lines.some((l) => NO_DATA.test(l))) return [];
  const frames: number[][] = [];
  let multi: string | null = null;
  for (const line of lines) {
    let hex = line.replace(/\s/g, '').toUpperCase();
    // ISO-TP multi-frame output: a byte-count line ("00A") followed by "0:…", "1:…".
    const part = /^([0-9A-F]):([0-9A-F]+)$/.exec(hex);
    if (part) {
      multi = (multi ?? '') + part[2];
      continue;
    }
    if (/^[0-9A-F]{3}$/.test(hex)) continue;
    if (!/^[0-9A-F]+$/.test(hex)) continue;
    if (hex.length % 2 === 1) hex = hex.slice(3);
    if (hex.startsWith(service)) frames.push(bytesOf(hex.slice(2)));
  }
  if (multi?.startsWith(service)) frames.push(bytesOf(multi.slice(2)));
  return frames;
}

const bytesOf = (hex: string) => {
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  return bytes;
};

/**
 * Parses a mode 03 / 07 / 0A reply into unique codes. CAN replies start with the number of codes,
 * older protocols send three codes per frame padded with zeros.
 */
export function parseDtcReply(raw: string, service: '43' | '47' | '4A'): string[] {
  const codes: string[] = [];
  for (const bytes of responseFrames(raw, service)) {
    const canStyle = bytes.length % 2 === 1 && bytes[0]! * 2 <= bytes.length - 1;
    const data = canStyle ? bytes.slice(1, 1 + bytes[0]! * 2) : bytes;
    for (let i = 0; i + 1 < data.length; i += 2) {
      const code = decodeDtc(data[i]!, data[i + 1]!);
      if (code && !codes.includes(code)) codes.push(code);
    }
  }
  return codes;
}

/** Mode 01 PID 01: check engine light and number of stored codes. */
export function parseMonitorStatus(bytes: number[] | null): { milOn: boolean; storedCount: number } | null {
  if (!bytes || bytes.length < 1) return null;
  return { milOn: (bytes[0]! & 0x80) !== 0, storedCount: bytes[0]! & 0x7f };
}

/** True for codes whose meaning is defined by the manufacturer, not by SAE J2012 / ISO 15031-6. */
export function isManufacturerCode(code: string): boolean {
  const system = code[0];
  const digit = code[1];
  if (system === 'P') return digit === '1' || (digit === '3' && /^P3[0-3]/.test(code));
  return digit === '1' || digit === '2';
}

/** German descriptions of common generic codes, focused on VW group petrol and diesel engines. */
const DESCRIPTIONS: Record<string, string> = {
  P0010: 'Nockenwellenversteller Bank 1: Stromkreis',
  P0011: 'Nockenwellenverstellung Bank 1: Frühverstellung oder Systemleistung',
  P0016: 'Kurbelwelle und Nockenwelle Bank 1 Sensor A: Zuordnung unplausibel',
  P0030: 'Lambdasonde Bank 1 Sensor 1: Heizung, Stromkreis',
  P0068: 'Saugrohrdruck oder Luftmasse passt nicht zur Drosselklappenstellung',
  P0087: 'Kraftstoffdruck im Verteilerrohr zu niedrig',
  P0088: 'Kraftstoffdruck im Verteilerrohr zu hoch',
  P0089: 'Kraftstoffdruckregler 1: Leistung',
  P0101: 'Luftmassenmesser: Bereich oder Leistung',
  P0102: 'Luftmassenmesser: Signal zu niedrig',
  P0103: 'Luftmassenmesser: Signal zu hoch',
  P0106: 'Saugrohrdrucksensor: Bereich oder Leistung',
  P0111: 'Ansauglufttemperatursensor: Bereich oder Leistung',
  P0113: 'Ansauglufttemperatursensor: Signal zu hoch',
  P0117: 'Kühlmitteltemperatursensor: Signal zu niedrig',
  P0118: 'Kühlmitteltemperatursensor: Signal zu hoch',
  P0121: 'Drosselklappenstellung Sensor A: Bereich oder Leistung',
  P0128: 'Kühlmitteltemperatur unter Regeltemperatur (Thermostat)',
  P0130: 'Lambdasonde Bank 1 Sensor 1: Stromkreis',
  P0133: 'Lambdasonde Bank 1 Sensor 1: reagiert zu langsam',
  P0135: 'Lambdasonde Bank 1 Sensor 1: Heizung, Stromkreis',
  P0141: 'Lambdasonde Bank 1 Sensor 2: Heizung, Stromkreis',
  P0171: 'Gemisch zu mager (Bank 1)',
  P0172: 'Gemisch zu fett (Bank 1)',
  P0201: 'Einspritzventil Zylinder 1: Stromkreis',
  P0202: 'Einspritzventil Zylinder 2: Stromkreis',
  P0203: 'Einspritzventil Zylinder 3: Stromkreis',
  P0204: 'Einspritzventil Zylinder 4: Stromkreis',
  P0234: 'Ladedruck zu hoch (Overboost)',
  P0236: 'Ladedrucksensor A: Bereich oder Leistung',
  P0299: 'Ladedruck zu niedrig (Underboost)',
  P0300: 'Zufällige oder mehrfache Fehlzündungen erkannt',
  P0301: 'Fehlzündung Zylinder 1',
  P0302: 'Fehlzündung Zylinder 2',
  P0303: 'Fehlzündung Zylinder 3',
  P0304: 'Fehlzündung Zylinder 4',
  P0325: 'Klopfsensor 1 Bank 1: Stromkreis',
  P0335: 'Kurbelwellensensor A: Stromkreis',
  P0340: 'Nockenwellensensor A Bank 1: Stromkreis',
  P0351: 'Zündspule A (Zylinder 1): Stromkreis',
  P0352: 'Zündspule B (Zylinder 2): Stromkreis',
  P0353: 'Zündspule C (Zylinder 3): Stromkreis',
  P0354: 'Zündspule D (Zylinder 4): Stromkreis',
  P0401: 'Abgasrückführung: Durchfluss zu gering',
  P0411: 'Sekundärluftsystem: falscher Durchfluss',
  P0420: 'Katalysator Bank 1: Wirkungsgrad unter Schwellwert',
  P0441: 'Tankentlüftung: falscher Spüldurchfluss',
  P0442: 'Tankentlüftung: kleines Leck erkannt',
  P0455: 'Tankentlüftung: großes Leck erkannt',
  P0456: 'Tankentlüftung: sehr kleines Leck erkannt',
  P0500: 'Geschwindigkeitssensor A',
  P0505: 'Leerlaufregelung',
  P0507: 'Leerlaufdrehzahl höher als erwartet',
  P0562: 'Bordspannung zu niedrig',
  P0563: 'Bordspannung zu hoch',
  P0571: 'Bremslichtschalter A: Stromkreis',
  P0600: 'Serielle Kommunikationsverbindung',
  P0601: 'Steuergerät: Prüfsummenfehler im Speicher',
  P0700: 'Getriebesteuerung meldet einen Fehler (Getriebesteuergerät abfragen)',
  P2015: 'Saugrohrklappen Positionssensor Bank 1: Bereich oder Leistung',
  P2096: 'Gemischregelung nach Katalysator zu mager (Bank 1)',
  P2097: 'Gemischregelung nach Katalysator zu fett (Bank 1)',
  P2187: 'Gemisch im Leerlauf zu mager (Bank 1)',
  P2188: 'Gemisch im Leerlauf zu fett (Bank 1)',
  P2279: 'Ansaugsystem undicht (Falschluft)',
  P2293: 'Kraftstoffdruckregler 2: Leistung',
  U0100: 'Keine Kommunikation mit dem Motorsteuergerät',
  U0101: 'Keine Kommunikation mit dem Getriebesteuergerät',
  U0121: 'Keine Kommunikation mit dem ABS-Steuergerät',
  U0155: 'Keine Kommunikation mit dem Kombiinstrument',
};

const P_GROUPS: Record<string, string> = {
  '0': 'Kraftstoff- und Luftzumessung, Zusatzemissionen',
  '1': 'Kraftstoff- und Luftzumessung',
  '2': 'Kraftstoff- und Luftzumessung (Einspritzung)',
  '3': 'Zündsystem oder Fehlzündungen',
  '4': 'Zusätzliche Abgasregelung',
  '5': 'Geschwindigkeit, Leerlauf und Zusatzeingänge',
  '6': 'Steuergerät und Ausgänge',
  '7': 'Getriebe',
  '8': 'Getriebe',
  '9': 'Getriebe',
  A: 'Hybridantrieb',
};

const SYSTEM_NAMES: Record<string, string> = {
  P: 'Antrieb',
  C: 'Fahrwerk',
  B: 'Karosserie',
  U: 'Netzwerk',
};

export interface DtcInfo {
  code: string;
  /** Plain-text meaning, or the code's group when the exact code is not in the table. */
  description: string;
  /** False when only the group is known. */
  exact: boolean;
  manufacturer: boolean;
}

/** Plain-text meaning of a code, falling back to its group and system. */
export function describeDtc(code: string): DtcInfo {
  const exact = DESCRIPTIONS[code];
  const manufacturer = isManufacturerCode(code);
  if (exact) return { code, description: exact, exact: true, manufacturer };
  if (manufacturer) {
    return {
      code,
      description: `Herstellerspezifisch (${SYSTEM_NAMES[code[0]!] ?? 'unbekannt'}), Details mit VCDS auslesen`,
      exact: false,
      manufacturer,
    };
  }
  const group = code[0] === 'P' && code[1] === '0' ? P_GROUPS[code[2]!] : undefined;
  return {
    code,
    description: group ?? SYSTEM_NAMES[code[0]!] ?? 'Unbekannt',
    exact: false,
    manufacturer,
  };
}

export interface FaultReport {
  milOn: boolean | null;
  stored: string[];
  pending: string[];
}

/** Reads the engine control unit's fault memory: check engine light, stored and pending codes. */
export async function readFaults(elm: Pick<Elm327, 'command'>): Promise<FaultReport> {
  const status = parseMonitorStatus(parseMode01(await elm.command('0101'), '01'));
  const stored = parseDtcReply(await elm.command('03'), '43');
  const pending = parseDtcReply(await elm.command('07'), '47');
  return { milOn: status?.milOn ?? null, stored, pending };
}

/** Clears codes and readiness monitors (mode 04). The engine should be off with the ignition on. */
export async function clearFaults(elm: Pick<Elm327, 'command'>): Promise<void> {
  const reply = cleanReply(await elm.command('04'));
  if (!reply.some((line) => line.replace(/\s/g, '').toUpperCase().includes('44'))) {
    throw new ObdError('Das Steuergerät hat das Löschen nicht bestätigt. Motor aus, Zündung an und erneut versuchen.');
  }
}
