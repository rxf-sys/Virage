import { describe, expect, it } from 'vitest';
import { changedBytes, diffUnits } from './codings';
import type { ControlUnit } from './types';

const unit = (patch: Partial<ControlUnit> = {}): ControlUnit => ({
  address: '09', name: 'Zentralelektrik', partNumber: '5Q0 937 084', component: 'BCM H28 0151', coding: '039D9D', subsystems: [], ...patch,
});
const wiper = (coding: string) => ({ number: 1, partNumber: '5G1 955 119 A', component: 'WWS 0705', coding });

describe('changedBytes', () => {
  it('counts bytes from 0 and bits from the right', () => {
    expect(changedBytes('0125001A', '0125001C')).toEqual(['Byte 3: 1A → 1C (Bit 1 aus, Bit 2 an)']);
  });

  it('leaves short codings and those of another length to the text', () => {
    expect(changedBytes('0021122', '0021123')).toEqual([]);
    expect(changedBytes('0125001A', '0125001A00')).toEqual([]);
  });
});

describe('diffUnits', () => {
  it('finds nothing between equal scans', () => {
    expect(diffUnits([unit({ subsystems: [wiper('01')] })], [unit({ subsystems: [wiper('01')] })])).toEqual([]);
  });

  it('compares units behind a unit and reports a missing one once', () => {
    const [changed] = diffUnits([unit({ subsystems: [wiper('039D9D')] })], [unit({ subsystems: [wiper('039DDD')] })]);
    expect(changed?.changes).toEqual([{ field: 'Untergerät 1, Codierung', from: '039D9D', to: '039DDD', bytes: [] }]);
    const [missing] = diffUnits([unit({ subsystems: [wiper('039D9D')] })], [unit()]);
    expect(missing?.changes).toEqual([{ field: 'Untergerät 1', from: '5G1 955 119 A · WWS 0705 · 039D9D', to: null, bytes: [] }]);
  });

  it('does not take a unit that was not reached for a changed one', () => {
    const silent = unit({ partNumber: null, component: null, coding: null });
    expect(diffUnits([unit()], [silent])).toEqual([{ address: '09', name: 'Zentralelektrik', kind: 'unreachable', changes: [] }]);
    expect(diffUnits([silent], [unit()])).toEqual([]);
    expect(diffUnits([unit()], [])).toEqual([{ address: '09', name: 'Zentralelektrik', kind: 'removed', changes: [] }]);
  });
});
