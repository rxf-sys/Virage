import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { describeAuthError } from './passkey';

describe('describeAuthError', () => {
  it('tells rejected input, throttling and a cancelled prompt apart', () => {
    expect(describeAuthError(new ApiError(401, 'x'), 'Falscher Code')).toBe('Falscher Code');
    expect(describeAuthError(new ApiError(429, 'x'), '')).toContain('Zu viele Versuche');
    expect(describeAuthError(Object.assign(new Error('x'), { name: 'NotAllowedError' }), '')).toContain('Abgebrochen');
    expect(describeAuthError(new TypeError('Failed to fetch'), '')).toContain('Verbindung');
  });
});
