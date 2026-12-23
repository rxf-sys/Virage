import { describe, expect, it } from 'vitest';
import { germanChannelName } from './channelNames';

describe('germanChannelName', () => {
  it('translates the usual names of VCDS', () => {
    expect(germanChannelName('Engine speed')).toBe('Motordrehzahl');
    expect(germanChannelName("RPM's")).toBe('Motordrehzahl');
    expect(germanChannelName('IDE00021-Vehicle speed')).toBe('Geschwindigkeit');
  });

  it('tells actual and specified values apart', () => {
    expect(germanChannelName('Boost pressure actual')).toBe('Ladedruck Ist');
    expect(germanChannelName('Charge air pressure: specified value')).toBe('Ladedruck Soll');
    expect(germanChannelName('Fuel rail pressure (actual)')).toBe('Raildruck Ist');
  });

  it('keeps names it does not know', () => {
    expect(germanChannelName('Drehzahl')).toBe('Drehzahl');
    expect(germanChannelName('IDE01234-Something actual')).toBe('IDE01234-Something actual');
    expect(germanChannelName('')).toBe('');
  });
});
