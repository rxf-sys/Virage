import { afterEach, describe, expect, it } from 'vitest';
import { ChunkLoadError, loadChunk, mayReload } from './chunks';

afterEach(() => sessionStorage.clear());

describe('loadChunk', () => {
  it('marks a failed download as such and keeps its cause', async () => {
    const cause = new TypeError('Failed to fetch dynamically imported module');
    await expect(loadChunk(() => Promise.reject(cause))).rejects.toSatisfy((e: unknown) => e instanceof ChunkLoadError && e.cause === cause);
    await expect(loadChunk(() => Promise.resolve(1))).resolves.toBe(1);
  });
});

describe('mayReload', () => {
  it('allows one reload and then waits, so a page that stays broken does not reload forever', () => {
    expect(mayReload(1_000_000)).toBe(true);
    expect(mayReload(1_010_000)).toBe(false);
    expect(mayReload(1_100_000)).toBe(true);
  });
});
