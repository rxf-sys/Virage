import { PID_BY_CODE, type PidDefinition } from './pids';

/** Sends one command line to an ELM327-compatible adapter and resolves with its raw reply. */
export interface ObdTransport {
  send(command: string): Promise<string>;
  close(): Promise<void>;
}

export class ObdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ObdError';
  }
}

/** Replies that mean "no answer for this request", not a broken connection. */
const NO_DATA = /NO DATA|UNABLE TO CONNECT|CAN ERROR|BUS INIT|STOPPED|\?/;

/** Removes echo, prompt, "SEARCHING..." and whitespace; returns the remaining lines. */
export function cleanReply(raw: string): string[] {
  return raw
    .replace(/>/g, '')
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !/^SEARCHING/i.test(line));
}

/**
 * Extracts the data bytes after `marker`, the service and PID a reply starts with. Accepts replies with or without
 * spaces and with CAN headers or several ECUs answering; the first matching frame wins.
 */
export function parseReply(raw: string, marker: string): number[] | null {
  const lines = cleanReply(raw);
  if (lines.some((l) => NO_DATA.test(l))) return null;
  for (const line of lines) {
    let hex = line.replace(/\s/g, '').toUpperCase();
    if (!/^[0-9A-F]+$/.test(hex)) continue;
    // 11-bit CAN headers (ATH1, e.g. "7E8") are three hex digits; drop them to keep byte alignment.
    if (hex.length % 2 === 1) hex = hex.slice(3);
    const at = hex.indexOf(marker);
    if (at < 0 || at % 2 !== 0) continue;
    const data = hex.slice(at + marker.length);
    const bytes: number[] = [];
    for (let i = 0; i + 1 < data.length; i += 2) bytes.push(parseInt(data.slice(i, i + 2), 16));
    return bytes;
  }
  return null;
}

/** Data bytes of a mode 01 reply for `pid`. */
export const parseMode01 = (raw: string, pid: string) => parseReply(raw, `41${pid.toUpperCase()}`);

/** Decodes a value; null when the reply is missing or too short. */
export function decodePid(def: PidDefinition, raw: string): number | null {
  const bytes = parseMode01(raw, def.pid);
  if (!bytes || bytes.length < def.bytes) return null;
  return Math.round(def.decode(bytes) * 100) / 100;
}

/** Reads the "PIDs supported" bitmaps (0100, 0120, 0140) into PID codes. */
export function parseSupported(base: number, bytes: number[]): string[] {
  const out: string[] = [];
  bytes.slice(0, 4).forEach((byte, i) => {
    for (let bit = 0; bit < 8; bit++) {
      if (byte & (0x80 >> bit)) out.push((base + i * 8 + bit + 1).toString(16).toUpperCase().padStart(2, '0'));
    }
  });
  return out;
}

export const INIT_COMMANDS = ['ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATSP0'];

/** ELM327 session: initialisation, one command at a time, PID reads. */
export class Elm327 {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly transport: ObdTransport) {}

  /** Runs commands strictly one after another; the adapter cannot handle overlapping requests. */
  command(cmd: string): Promise<string> {
    const run = this.queue.then(() => this.transport.send(cmd));
    this.queue = run.catch(() => undefined);
    return run;
  }

  async init(): Promise<string> {
    let version = '';
    for (const cmd of INIT_COMMANDS) {
      const reply = await this.command(cmd);
      if (cmd === 'ATZ') version = cleanReply(reply).find((l) => /ELM|OBD|STN|V\d/i.test(l)) ?? '';
    }
    // The first request after ATSP0 searches for the protocol and can take several seconds.
    const probe = await this.command('0100');
    if (!parseMode01(probe, '00')) {
      throw new ObdError('Keine Antwort vom Motorsteuergerät. Ist die Zündung an?');
    }
    return version;
  }

  async supportedPids(): Promise<string[]> {
    const supported: string[] = [];
    for (const base of [0x00, 0x20, 0x40]) {
      const pid = base.toString(16).toUpperCase().padStart(2, '0');
      const bytes = parseMode01(await this.command(`01${pid}`), pid);
      if (!bytes) break;
      const list = parseSupported(base, bytes);
      supported.push(...list);
      // The last bit of each block says whether the next block exists.
      if (!list.includes((base + 0x20).toString(16).toUpperCase().padStart(2, '0'))) break;
    }
    return supported.filter((p) => PID_BY_CODE.has(p));
  }

  async read(pid: string): Promise<number | null> {
    const def = PID_BY_CODE.get(pid);
    if (!def) throw new ObdError(`Unbekannte PID ${pid}`);
    return decodePid(def, await this.command(`01${pid}`));
  }

  close(): Promise<void> {
    return this.transport.close();
  }
}
