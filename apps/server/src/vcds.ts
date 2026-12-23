/**
 * Parser for VCDS measuring-value logs (CSV).
 *
 * VCDS writes a few header lines (date, controller, group labels), a row of value names and a row of units in
 * which every block of values starts with a time-stamp column ("TIME STAMP", or "TIME" above "STAMP"). Each
 * block has its own time stamps. An optional "Marker" column precedes the first block. Values use a dot as
 * decimal separator; files re-saved by a German spreadsheet may use ";" and a decimal comma instead, which is
 * detected as well.
 */
import type { LogChannel } from '@virage/shared';

export interface ParsedLog {
  recordedAt: string | null;
  /** Free text from the first line, e.g. VCDS version or controller part number. */
  source: string | null;
  channels: LogChannel[];
  /** Per channel id: [times in seconds from start, values]. */
  series: Record<string, [number[], number[]]>;
  /** Times (seconds from start) where the marker button was pressed. */
  markers: number[];
  durationS: number;
  sampleCount: number;
}

export class LogParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LogParseError';
  }
}

export const MAX_CHANNELS = 64;
export const MAX_ROWS = 200_000;

const STAMP = /^(time\s*)?stamp$/i;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const GERMAN_MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const MONTH_NUMBERS = new Map([MONTHS, GERMAN_MONTHS].flatMap((names) => names.map((name, index) => [name, index + 1] as const)));

/** Decodes UTF-8, falling back to Windows-1252 (VCDS writes "°C" in the ANSI code page). */
export function decodeLog(buffer: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder('windows-1252').decode(buffer);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Splits one CSV line, honouring double quotes. */
export function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function detectDelimiter(lines: string[]): ',' | ';' {
  const sample = lines.slice(0, 20).join('\n');
  const commas = sample.split(',').length;
  const semicolons = sample.split(';').length;
  return semicolons > commas ? ';' : ',';
}

/** Parses "Thursday,04,September,2003,16:11:49:12345" style first lines into a local ISO timestamp. */
export function parseRecordedAt(cells: string[]): string | null {
  const monthIndex = cells.findIndex((c) => MONTH_NUMBERS.has(c.toLowerCase()));
  if (monthIndex < 1) return null;
  const day = Number(cells[monthIndex - 1]);
  const year = Number(cells[monthIndex + 1]);
  const time = /^(\d{1,2}):(\d{2}):(\d{2})/.exec(cells[monthIndex + 2] ?? '');
  if (!Number.isInteger(day) || !Number.isInteger(year) || day < 1 || day > 31 || year < 1990) return null;
  const pad = (n: number | string) => String(n).padStart(2, '0');
  const date = `${year}-${pad(MONTH_NUMBERS.get(cells[monthIndex]!.toLowerCase())!)}-${pad(day)}`;
  return time ? `${date}T${pad(time[1]!)}:${time[2]}:${time[3]}` : date;
}

/** Group label of a block, e.g. "Group A:,'003" above the block → "003". */
function groupLabel(rows: string[][], stampCol: number): string | null {
  for (const row of rows) {
    for (const cell of [row[stampCol + 1], row[stampCol]]) {
      const match = cell ? /^'?(\d{1,3})$/.exec(cell) : null;
      if (match) return match[1]!.padStart(3, '0');
    }
  }
  return null;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export function parseVcdsCsv(text: string): ParsedLog {
  const lines = text.split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop();
  if (lines.length === 0) throw new LogParseError('Die Datei ist leer.');

  const delimiter = detectDelimiter(lines);
  const toNumber = (cell: string | undefined) => {
    if (cell === undefined || cell === '') return Number.NaN;
    return Number(delimiter === ';' ? cell.replace(',', '.') : cell);
  };

  const headerRows = lines.slice(0, 30).map((l) => splitCsvLine(l, delimiter));
  const unitsIndex = headerRows.findIndex((row) => row.some((c) => STAMP.test(c)));
  if (unitsIndex < 0) {
    throw new LogParseError('Keine VCDS-Messwertdatei: Es fehlt die Zeitstempel-Spalte (TIME STAMP).');
  }
  const units = headerRows[unitsIndex]!;
  const names = unitsIndex > 0 ? headerRows[unitsIndex - 1]! : [];
  const above = headerRows.slice(1, Math.max(1, unitsIndex - 1));

  const stampCols = units.flatMap((c, i) => (STAMP.test(c) ? [i] : []));
  const firstStamp = stampCols[0]!;
  const markerCol = names.findIndex((c, i) => i < firstStamp && /^marker$/i.test(c));

  interface Column {
    col: number;
    stampCol: number;
    channel: Omit<LogChannel, 'min' | 'max' | 'avg' | 'count'>;
  }
  const columns: Column[] = [];
  let currentStamp = -1;
  for (let col = firstStamp; col < Math.max(units.length, names.length); col++) {
    if (stampCols.includes(col)) {
      currentStamp = col;
      continue;
    }
    const name = names[col] ?? '';
    const unit = units[col] ?? '';
    if (!name && !unit) continue;
    columns.push({
      col,
      stampCol: currentStamp,
      channel: {
        id: `c${columns.length}`,
        name: name || `Kanal ${columns.length + 1}`,
        unit: unit || null,
        group: groupLabel(above, currentStamp),
      },
    });
  }
  if (columns.length === 0) throw new LogParseError('Die Datei enthält keine Messwert-Spalten.');
  if (columns.length > MAX_CHANNELS) {
    throw new LogParseError(`Zu viele Messwerte: höchstens ${MAX_CHANNELS} Spalten werden unterstützt.`);
  }

  const dataLines = lines.slice(unitsIndex + 1);
  if (dataLines.length > MAX_ROWS) {
    throw new LogParseError(`Die Datei ist zu lang: höchstens ${MAX_ROWS.toLocaleString('de-DE')} Zeilen.`);
  }

  const raw = columns.map(() => [[], []] as [number[], number[]]);
  const markers: number[] = [];
  let minTime = Number.POSITIVE_INFINITY;
  let maxTime = Number.NEGATIVE_INFINITY;
  let sampleCount = 0;

  for (const line of dataLines) {
    if (line.trim() === '') continue;
    const cells = splitCsvLine(line, delimiter);
    let rowHasData = false;
    columns.forEach((column, index) => {
      const t = toNumber(cells[column.stampCol]);
      const v = toNumber(cells[column.col]);
      if (!Number.isFinite(t) || !Number.isFinite(v)) return;
      raw[index]![0].push(t);
      raw[index]![1].push(v);
      if (t < minTime) minTime = t;
      if (t > maxTime) maxTime = t;
      rowHasData = true;
    });
    if (rowHasData) sampleCount++;
    if (markerCol >= 0 && cells[markerCol]) {
      const t = toNumber(cells[firstStamp]);
      if (Number.isFinite(t)) markers.push(t);
    }
  }
  if (sampleCount === 0) throw new LogParseError('Die Datei enthält keine Messwerte.');

  const channels: LogChannel[] = [];
  const series: ParsedLog['series'] = {};
  columns.forEach((column, index) => {
    const [times, values] = raw[index]!;
    if (values.length === 0) return;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    let sum = 0;
    for (const v of values) {
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    channels.push({ ...column.channel, min, max, avg: round(sum / values.length), count: values.length });
    series[column.channel.id] = [times.map((t) => round(t - minTime)), values];
  });

  const first = headerRows[0] ?? [];
  const sourceText = first.filter((c) => /vcds|version|\d{3}\s?\d{3}\s?\d{3}/i.test(c)).join(' · ');

  return {
    recordedAt: parseRecordedAt(first),
    source: sourceText || null,
    channels,
    series,
    markers: markers.map((t) => round(t - minTime)),
    durationS: round(maxTime - minTime),
    sampleCount,
  };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface RecordedChannel {
  name: string;
  unit: string | null;
}

const csvCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/**
 * Writes channels in the classic VCDS layout (one TIME STAMP column per channel), so a live recording can be
 * stored, downloaded and re-imported like any VCDS log.
 */
export function toVcdsCsv(
  recordedAt: string,
  source: string,
  channels: RecordedChannel[],
  series: [number[], number[]][],
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(recordedAt);
  const lines: string[] = [];
  if (match) {
    const [, y, m, d, time] = match;
    const weekday = WEEKDAYS[new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).getUTCDay()]!;
    const month = MONTHS[Number(m) - 1]!;
    lines.push([weekday, d, month.charAt(0).toUpperCase() + month.slice(1), y, time, csvCell(source)].join(','));
  } else {
    lines.push(csvCell(source));
  }
  lines.push(channels.flatMap((c) => ['TIME', csvCell(c.name)]).join(','));
  lines.push(channels.flatMap((c) => ['STAMP', csvCell(c.unit ?? '')]).join(','));
  const rows = Math.max(0, ...series.map(([t]) => t.length));
  for (let r = 0; r < rows; r++) {
    lines.push(
      series
        .flatMap(([t, v]) => (r < t.length ? [String(t[r]), String(v[r])] : ['', '']))
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}
