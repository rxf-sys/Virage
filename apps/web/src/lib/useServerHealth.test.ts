import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useServerHealth } from './useServerHealth';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('useServerHealth', () => {
  it('is online when the server reports ok', async () => {
    const fetchImpl = vi.fn(async () => json({ status: 'ok' }));
    const { result } = renderHook(() => useServerHealth(fetchImpl));
    expect(result.current).toBe('checking');
    await waitFor(() => expect(result.current).toBe('online'));
  });

  it('is offline when the server is degraded', async () => {
    const fetchImpl = vi.fn(async () => json({ status: 'degraded' }, 503));
    const { result } = renderHook(() => useServerHealth(fetchImpl));
    await waitFor(() => expect(result.current).toBe('offline'));
  });

  it('is offline when the request fails', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('network down');
    });
    const { result } = renderHook(() => useServerHealth(fetchImpl));
    await waitFor(() => expect(result.current).toBe('offline'));
  });
});
