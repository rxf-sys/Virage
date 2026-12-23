import type { ObdTransport } from './elm327';

const hex = (n: number, bytes = 1) =>
  Math.max(0, Math.min(256 ** bytes - 1, Math.round(n)))
    .toString(16)
    .toUpperCase()
    .padStart(bytes * 2, '0');

/** Mode 02, frame 0: P0171 was stored while cruising. */
const FREEZE_FRAME: Record<string, string> = {
  '020000': '5E380001',
  '020200': '0171',
  '020400': '5C',
  '020500': '83',
  '020600': '8F',
  '020700': '9B',
  '020B00': '4E',
  '020C00': '2648',
  '020D00': '5A',
  '022000': '00000000',
};

/** Mode 06: what an adapter without headers prints for replies of several frames. */
const MONITOR_TESTS: Record<string, string> = {
  '0600': '460080000001',
  '0620': '462080000001',
  '0640': '464000000001',
  '0660': '466000000001',
  '0680': '468000000001',
  '06A0': '46A078000000',
  '0601': '013\r0:4601010B02D0\r1:01F40384018190\r2:00788000012C00',
  '0621': '00A\r0:462185200064\r1:0000009A000000',
  '06A2': '013\r0:46A20B240140\r1:000000FAA20C24\r2:0000000000FA00',
  '06A3': '00A\r0:46A30B240000\r1:000000FA000000',
  '06A4': '00A\r0:46A40B240000\r1:000000FA000000',
  '06A5': '00A\r0:46A50B240000\r1:000000FA000000',
};
const RESET_TESTS: Record<string, string> = { '0600': '460000000000' };

/**
 * Pretends to be an ELM327 on a warm VW 2.0 TSI: idle, pull through the gears, cruise, repeat.
 * `now` is injectable so tests are deterministic.
 */
export class SimulatorTransport implements ObdTransport {
  private readonly start: number;
  /** Fault memory of the simulated engine; cleared by mode 04. */
  private faults = { stored: ['0171', '0301'], pending: ['0420'] };
  /** Clearing also resets the self tests. */
  private cleared = false;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.start = now();
  }

  private freezeFrame(cmd: string): string {
    const data = this.cleared ? undefined : FREEZE_FRAME[cmd];
    return data ? `42${cmd.slice(2)}${data}` : 'NO DATA';
  }

  private state() {
    const t = ((this.now() - this.start) / 1000) % 40;
    let rpm: number;
    let speed: number;
    let throttle: number;
    if (t < 5) {
      rpm = 820 + Math.sin(t * 5) * 15;
      speed = 0;
      throttle = 0;
    } else if (t < 25) {
      const gearT = (t - 5) % 5;
      const gear = Math.floor((t - 5) / 5) + 1;
      rpm = 2200 + gearT * 900;
      speed = gear * 28 + gearT * 9;
      throttle = 95;
    } else {
      rpm = 2100 + Math.sin(t) * 60;
      speed = 120 - (t - 25) * 3;
      throttle = 18;
    }
    const load = throttle > 50 ? 92 : throttle > 0 ? 35 : 20;
    const map = throttle > 50 ? 235 : throttle > 0 ? 95 : 32;
    return { rpm, speed, throttle, load, map, maf: (rpm * load) / 2400, ignition: throttle > 50 ? 6 : 24 };
  }

  async send(command: string): Promise<string> {
    const cmd = command.trim().toUpperCase();
    // ISO 14229 mirrors the PIDs of service 01 as identifiers F400 to F4FF.
    const mirrored = /^22F4([0-9A-F]{2})$/.exec(cmd)?.[1];
    if (mirrored) return (await this.send(`01${mirrored}`)).replace(`41${mirrored}`, `62F4${mirrored}`);
    await new Promise((resolve) => setTimeout(resolve, 15));
    if (cmd === 'ATZ') return '\r\rELM327 v1.5 (Simulator)\r\r>';
    if (cmd === 'ATDPN') return 'A6\r\r>';
    if (cmd.startsWith('AT')) return 'OK\r\r>';
    if (cmd === '03' || cmd === '07') {
      const codes = cmd === '03' ? this.faults.stored : this.faults.pending;
      return `4${cmd[1]}${hex(codes.length)}${codes.join('')}\r\r>`;
    }
    if (cmd === '04') {
      this.faults = { stored: [], pending: [] };
      this.cleared = true;
      return '44\r\r>';
    }
    if (cmd.startsWith('02')) return `${this.freezeFrame(cmd)}\r\r>`;
    if (cmd.startsWith('06')) return `${this.cleared ? RESET_TESTS[cmd] ?? 'NO DATA' : MONITOR_TESTS[cmd] ?? 'NO DATA'}\r\r>`;
    const s = this.state();
    const reply = (pid: string, data: string) => `41${pid}${data}\r\r>`;
    switch (cmd) {
      case '0100':
        return reply('00', 'BE3FB813');
      case '0101':
        return reply('01', `${hex((this.faults.stored.length > 0 ? 0x80 : 0) | this.faults.stored.length)}0765${this.cleared ? '65' : '04'}`);
      case '0120':
        return reply('20', 'A005B011');
      case '0140':
        return reply('40', 'FED08410');
      case '010C':
        return reply('0C', hex(s.rpm * 4, 2));
      case '010D':
        return reply('0D', hex(s.speed));
      case '0105':
        return reply('05', hex(90 + 40));
      case '010F':
        return reply('0F', hex(32 + s.load / 10 + 40));
      case '010B':
        return reply('0B', hex(s.map));
      case '0104':
        return reply('04', hex((s.load * 255) / 100));
      case '0111':
        return reply('11', hex((s.throttle * 255) / 100));
      case '0110':
        return reply('10', hex(s.maf * 100, 2));
      case '010E':
        return reply('0E', hex((s.ignition + 64) * 2));
      case '0142':
        return reply('42', hex(14200 + Math.sin(this.now() / 900) * 80, 2));
      case '015C':
        return reply('5C', hex(98 + 40));
      default:
        return 'NO DATA\r\r>';
    }
  }

  async close(): Promise<void> {}
}
