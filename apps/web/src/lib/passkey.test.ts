import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { describeAuthError, deviceName } from './passkey';

describe('deviceName', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 'iPhone'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mac'],
    ['Mozilla/5.0 (Linux; Android 16; Pixel 9)', 'Android'],
    ['curl/8', 'Mein Gerät'],
  ])('%s → %s', (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name);
  });
});

describe('describeAuthError', () => {
  it('tells rejected input, throttling and a cancelled prompt apart', () => {
    expect(describeAuthError(new ApiError(401, 'x'), 'Falscher Code')).toBe('Falscher Code');
    expect(describeAuthError(new ApiError(429, 'x'), '')).toContain('Zu viele Versuche');
    expect(describeAuthError(Object.assign(new Error('x'), { name: 'NotAllowedError' }), '')).toContain('Abgebrochen');
    expect(describeAuthError(new TypeError('Failed to fetch'), '')).toContain('Verbindung');
  });
});
