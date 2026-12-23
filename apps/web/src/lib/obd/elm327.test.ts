import { describe, expect, it, vi } from 'vitest';
import { cleanReply, decodePid, Elm327, ObdError, type ObdTransport, parseMode01, parseSupported } from './elm327';
import { customDefinition, PID_BY_CODE } from './pids';
import { SimulatorTransport } from './simulator';

const def = (pid: string) => PID_BY_CODE.get(pid)!;

describe('reply parsing', () => {
  it('strips prompt, echo noise and SEARCHING', () => {
    expect(cleanReply('SEARCHING...\r41 0C 1A F8 \r\r>')).toEqual(['41 0C 1A F8']);
  });

  it('decodes mode 01 replies with and without spaces or headers', () => {
    expect(decodePid(def('0C'), '41 0C 1A F8\r\r>')).toBe(1726);
    expect(decodePid(def('0C'), '410C1AF8\r>')).toBe(1726);
    expect(decodePid(def('05'), '7E8 03 41 05 82\r>')).toBe(90);
    expect(decodePid(def('42'), '41 42 37 78\r>')).toBe(14.2);
    expect(decodePid(def('0E'), '41 0E 8C\r>')).toBe(6);
  });

  it('returns null for NO DATA, errors and short replies', () => {
    expect(decodePid(def('0C'), 'NO DATA\r\r>')).toBeNull();
    expect(decodePid(def('0C'), 'CAN ERROR\r>')).toBeNull();
    expect(decodePid(def('0C'), '41 0C 1A\r>')).toBeNull();
    expect(parseMode01('?\r>', '0C')).toBeNull();
  });

  it('reads the supported-PID bitmaps', () => {
    expect(parseSupported(0x00, [0xbe, 0x3f, 0xb8, 0x13])).toEqual([
      '01', '03', '04', '05', '06', '07', '0B', '0C', '0D', '0E', '0F', '10', '11', '13', '14', '15', '1C', '1F', '20',
    ]);
  });
});

describe('Elm327', () => {
  it('initialises the simulator, lists supported PIDs and reads values', async () => {
    const elm = new Elm327(new SimulatorTransport(() => 2000));
    expect(await elm.init()).toBe('ELM327 v1.5 (Simulator)');
    expect(await elm.supportedPids()).toEqual(['04', '05', '0B', '0C', '0D', '0E', '0F', '10', '11', '42', '5C']);
    expect(await elm.read('05')).toBe(90);
    expect(await elm.read('0C')).toBeGreaterThan(700);
  });

  it('sends commands strictly one at a time', async () => {
    let active = 0;
    let maxActive = 0;
    const transport: ObdTransport = {
      send: vi.fn(async (cmd: string) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return cmd === '010D' ? '41 0D 32\r>' : 'NO DATA\r>';
      }),
      close: async () => undefined,
    };
    const elm = new Elm327(transport);
    const results = await Promise.all([elm.read('0D'), elm.read('0C'), elm.read('0D')]);
    expect(results).toEqual([50, null, 50]);
    expect(maxActive).toBe(1);
  });

  it('keeps the queue running after a failed command', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce('41 0D 10\r>');
    const elm = new Elm327({ send, close: async () => undefined });
    await expect(elm.read('0D')).rejects.toThrow('timeout');
    expect(await elm.read('0D')).toBe(16);
  });

  it('asks a control unit for own values and everyone again afterwards', async () => {
    const sent: string[] = [];
    const answers: Record<string, string> = { '221040': '62 10 40 FF FE\r>', '010D': '41 0D 32\r>' };
    const elm = new Elm327({ send: async (cmd) => (sent.push(cmd), answers[cmd] ?? 'OK\r>'), close: async () => undefined });
    const pid = { id: 'own', name: 'Drehmoment', unit: 'Nm', request: '221040', header: '7E1', formula: '(signed(A)*256+B)/2', min: -100, max: 500, createdAt: '', updatedAt: '' };
    elm.setCustom([customDefinition(pid)!]);
    expect(await Promise.all([elm.read('own'), elm.read('own'), elm.read('0D')])).toEqual([-1, -1, 50]);
    expect(sent).toEqual(['ATSH7E1', '221040', '221040', 'ATSH7DF', '010D']);
    // Too few bytes, a negative answer, and a division by zero.
    for (const answer of ['62 10 40 FF\r>', '7F 22 31\r>']) {
      answers['221040'] = answer;
      expect(await elm.read('own')).toBeNull();
    }
    elm.setCustom([customDefinition({ ...pid, formula: '1/A' })!]);
    answers['221040'] = '62 10 40 00\r>';
    expect(await elm.read('own')).toBeNull();
  });

  it('fails init when the engine control unit does not answer', async () => {
    const elm = new Elm327({ send: async (cmd) => (cmd === '0100' ? 'UNABLE TO CONNECT\r>' : 'OK\r>'), close: async () => undefined });
    await expect(elm.init()).rejects.toThrow(ObdError);
  });
});
