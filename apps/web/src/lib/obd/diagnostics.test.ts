import { describe, expect, it } from 'vitest';
import { parseFrames, parseMonitorTests, parseReadiness, readFaults, readMonitorTests } from './diagnostics';
import { clearFaults } from './dtc';
import { Elm327 } from './elm327';
import { describeMonitorTest } from './monitorTests';
import { SimulatorTransport } from './simulator';

describe('parseReadiness', () => {
  it('names the self tests of petrol and diesel engines and those still open', () => {
    expect(parseReadiness([0x82, 0x07, 0x65, 0x04])).toEqual({
      engine: 'spark',
      monitors: [
        { id: 'misfire', complete: true }, { id: 'fuel', complete: true }, { id: 'components', complete: true },
        { id: 'catalyst', complete: true }, { id: 'evaporative', complete: false }, { id: 'oxygenSensor', complete: true }, { id: 'oxygenSensorHeater', complete: true },
      ],
    });
    expect(parseReadiness([0x00, 0x2e, 0xc8, 0x40])).toEqual({
      engine: 'compression',
      monitors: [
        { id: 'fuel', complete: false }, { id: 'components', complete: true },
        { id: 'boostPressure', complete: true }, { id: 'particulateFilter', complete: false }, { id: 'egrVvt', complete: true },
      ],
    });
    expect(parseReadiness([0x82])).toBeNull();
    expect(parseReadiness(null)).toBeNull();
  });
});

describe('parseFrames', () => {
  it('joins the frames and drops the padding', () => {
    expect(parseFrames('00A \r0: 46 21 85 20 00 64 \r1: 00 00 00 9A AA AA AA \r\r>', '46')).toEqual([0x21, 0x85, 0x20, 0x00, 0x64, 0, 0, 0, 0x9a]);
    expect(parseFrames('4600C0000001\r>', '46')).toEqual([0x00, 0xc0, 0, 0, 0x01]);
  });

  it('gives up on missing frames, mixed replies and no reply', () => {
    expect(parseFrames('013\r0:462185200064\r2:00000000000000\r>', '46')).toBeNull();
    expect(parseFrames('013\r0:462185200064\r1:0000009A000000\r>', '46')).toBeNull();
    expect(parseFrames('00A\r00A\r0:462185200064\r0:462185200064\r1:0000009A000000\r1:0000009A000000\r>', '46')).toBeNull();
    expect(parseFrames('NO DATA\r>', '46')).toBeNull();
  });
});

describe('describeMonitorTest', () => {
  const describe1 = (...bytes: number[]) => describeMonitorTest(parseMonitorTests(bytes)[0]!);

  it('scales the numbers and compares them with the limits', () => {
    expect(describe1(0x01, 0x01, 0x0b, 0x02, 0xd0, 0x01, 0xf4, 0x03, 0x84)).toEqual({
      monitor: 'Lambdasonde Bank 1 Sensor 1', test: 'Test 01', value: '0,72 V', limits: '0,5 bis 0,9 V', result: 'passed',
    });
    expect(describe1(0xa2, 0x0b, 0x24, 0x01, 0x40, 0x00, 0x00, 0x00, 0xfa)).toEqual({
      monitor: 'Fehlzündungen Zylinder 1', test: 'Mittel der letzten 10 Fahrten', value: '320', limits: 'höchstens 250', result: 'failed',
    });
  });

  it('reads signed numbers and leaves out limits at the end of the range', () => {
    // -5.0 °C, at least -10.0 °C.
    expect(describe1(0x85, 0x90, 0x96, 0xff, 0xce, 0xff, 0x9c, 0x7f, 0xff)).toMatchObject({ value: '-5 °C', limits: 'mindestens -10 °C', result: 'passed' });
    expect(describe1(0x31, 0x90, 0x01, 0x00, 0x05, 0x00, 0x00, 0xff, 0xff)).toMatchObject({ limits: 'ohne Grenze', result: 'passed' });
  });

  it('marks tests that have not run and shows numbers of an unknown unit as they are', () => {
    expect(describe1(0x21, 0x85, 0x20, 0, 0, 0, 0, 0, 0)).toMatchObject({ result: 'open' });
    expect(describe1(0xf0, 0x85, 0x7a, 0, 9, 0, 0, 0, 5)).toEqual({ monitor: 'Prüfung F0', test: 'Test 85', value: '9', limits: 'höchstens 5', result: 'failed' });
  });
});

describe('readFaults with the simulator', () => {
  it('reads codes, self tests and stored values, and what is left after clearing', async () => {
    const elm = new Elm327(new SimulatorTransport(() => 0));
    const report = await readFaults(elm);
    expect(report).toMatchObject({ milOn: true, stored: ['P0171', 'P0301'], pending: ['P0420'] });
    expect(report.readiness?.monitors.filter((m) => !m.complete)).toEqual([{ id: 'evaporative', complete: false }]);
    expect(report.freezeFrame?.code).toBe('P0171');
    expect(report.freezeFrame?.values).toEqual([
      { pid: '0C', value: 2450 }, { pid: '0D', value: 90 }, { pid: '05', value: 91 }, { pid: '0B', value: 78 },
      { pid: '04', value: 36.08 }, { pid: '06', value: 11.72 }, { pid: '07', value: 21.09 },
    ]);
    expect(report.monitorTests?.map((t) => t.monitor)).toEqual([0x01, 0x01, 0x21, 0xa2, 0xa2, 0xa3, 0xa4, 0xa5]);

    await clearFaults(elm);
    const cleared = await readFaults(elm);
    expect(cleared).toMatchObject({ milOn: false, stored: [], pending: [], freezeFrame: null, monitorTests: null });
    expect(cleared.readiness?.monitors.filter((m) => !m.complete)).toHaveLength(4);
  });

  it('leaves out mode 06 on cars without CAN', async () => {
    const commands: string[] = [];
    const command = async (cmd: string) => {
      commands.push(cmd);
      return 'A3\r>';
    };
    expect(await readMonitorTests({ command })).toBeNull();
    expect(commands).toEqual(['ATDPN']);
  });
});
