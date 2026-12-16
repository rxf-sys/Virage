import { describe, expect, it } from 'vitest';
import { clearFaults, decodeDtc, describeDtc, isManufacturerCode, parseDtcReply, parseMonitorStatus, readFaults } from './dtc';
import { Elm327 } from './elm327';
import { SimulatorTransport } from './simulator';

describe('decodeDtc', () => {
  it('decodes system, digits and padding', () => {
    expect(decodeDtc(0x01, 0x71)).toBe('P0171');
    expect(decodeDtc(0x03, 0x01)).toBe('P0301');
    expect(decodeDtc(0x12, 0x34)).toBe('P1234');
    expect(decodeDtc(0xc1, 0x00)).toBe('U0100');
    expect(decodeDtc(0x45, 0x6a)).toBe('C056A');
    expect(decodeDtc(0x00, 0x00)).toBeNull();
  });
});

describe('parseDtcReply', () => {
  it('reads CAN replies with a count byte', () => {
    expect(parseDtcReply('43020171 0301\r\r>', '43')).toEqual(['P0171', 'P0301']);
    expect(parseDtcReply('4300\r>', '43')).toEqual([]);
  });

  it('reads legacy frames of three codes padded with zeros', () => {
    expect(parseDtcReply('43 01 71 03 01 00 00\r43 04 20 00 00 00 00\r>', '43')).toEqual(['P0171', 'P0301', 'P0420']);
  });

  it('reads ISO-TP multi-frame output and pending codes', () => {
    const raw = '00B\r0:47040171030104\r1:20129900000000\r>';
    expect(parseDtcReply(raw, '47')).toEqual(['P0171', 'P0301', 'P0420', 'P1299']);
  });

  it('returns nothing for NO DATA', () => {
    expect(parseDtcReply('NO DATA\r>', '43')).toEqual([]);
  });
});

describe('parseMonitorStatus', () => {
  it('reads the check engine light and the stored count', () => {
    expect(parseMonitorStatus([0x82, 0x07, 0x65, 0x00])).toEqual({
      milOn: true,
      storedCount: 2,
    });
    expect(parseMonitorStatus([0x00])).toEqual({
      milOn: false,
      storedCount: 0,
    });
    expect(parseMonitorStatus(null)).toBeNull();
  });
});

describe('describeDtc', () => {
  it('describes known codes, groups and manufacturer codes', () => {
    expect(describeDtc('P0301')).toMatchObject({
      description: 'Fehlzündung Zylinder 1',
      exact: true,
      manufacturer: false,
    });
    expect(describeDtc('P0399')).toMatchObject({
      description: 'Zündsystem oder Fehlzündungen',
      exact: false,
    });
    expect(describeDtc('P1299').description).toMatch(/Herstellerspezifisch/);
    expect(isManufacturerCode('P2279')).toBe(false);
    expect(isManufacturerCode('P3000')).toBe(true);
    expect(isManufacturerCode('U1100')).toBe(true);
  });
});

describe('readFaults and clearFaults with the simulator', () => {
  it('reads stored and pending codes and clears them', async () => {
    const elm = new Elm327(new SimulatorTransport(() => 0));
    expect(await readFaults(elm)).toEqual({
      milOn: true,
      stored: ['P0171', 'P0301'],
      pending: ['P0420'],
    });
    await clearFaults(elm);
    expect(await readFaults(elm)).toEqual({
      milOn: false,
      stored: [],
      pending: [],
    });
  });

  it('rejects a clear that the control unit does not confirm', async () => {
    await expect(clearFaults({ command: async () => 'NO DATA\r>' })).rejects.toThrow(/nicht bestätigt/);
  });
});
