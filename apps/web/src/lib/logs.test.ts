import { describe, expect, it } from 'vitest';
import { makeVersion } from '../test/mockApi';
import { channelLabel, matchChannel, versionLabel } from './logs';
import type { LogChannel } from './types';

const channel = (patch: Partial<LogChannel>): LogChannel => ({
  id: 'c0',
  name: 'Boost',
  unit: 'mbar',
  group: null,
  min: 0,
  max: 1,
  avg: 0.5,
  count: 2,
  ...patch,
});

describe('log helpers', () => {
  it('labels channels with their group', () => {
    expect(channelLabel(channel({ group: '011' }))).toBe('Ladedruck (011)');
    expect(channelLabel(channel({}))).toBe('Ladedruck');
  });

  it('matches channels by name and unit, preferring the same group', () => {
    const candidates = [
      channel({ id: 'a', group: '003' }),
      channel({ id: 'b', group: '011' }),
      channel({ id: 'c', unit: 'hPa' }),
    ];
    expect(matchChannel(channel({ group: '011' }), candidates)?.id).toBe('b');
    expect(matchChannel(channel({ group: '999' }), candidates)?.id).toBe('a');
    expect(matchChannel(channel({ unit: '%' }), candidates)).toBeUndefined();
  });

  it('names the linked version', () => {
    expect(versionLabel([makeVersion()], 'ver1')).toBe('V1 · Serie');
    expect(versionLabel([makeVersion()], null)).toBeNull();
  });
});
