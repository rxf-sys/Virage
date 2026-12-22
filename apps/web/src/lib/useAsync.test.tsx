import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAsync } from './useAsync';
import { useReloadOnReturn } from './useReloadOnReturn';

afterEach(cleanup);

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useAsync', () => {
  it('keeps the previous data when a reload fails', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('first').mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useAsync(load, ['v1']));
    await waitFor(() => expect(result.current.data).toBe('first'));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error?.message).toBe('offline'));
    expect(result.current.data).toBe('first');
  });

  it('drops the data of other deps when loading fails', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('first').mockRejectedValueOnce(new Error('gone'));
    const { result, rerender } = renderHook(({ id }) => useAsync(load, [id]), { initialProps: { id: 'v1' } });
    await waitFor(() => expect(result.current.data).toBe('first'));
    rerender({ id: 'v2' });
    await waitFor(() => expect(result.current.error?.message).toBe('gone'));
    expect(result.current.data).toBeUndefined();
  });
});

describe('useReloadOnReturn', () => {
  it('reloads when the page becomes visible again or is restored from the back/forward cache', () => {
    const reload = vi.fn();
    const { unmount } = renderHook(() => useReloadOnReturn(reload));
    setVisibility('hidden');
    expect(reload).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(reload).toHaveBeenCalledTimes(1);

    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    expect(reload).toHaveBeenCalledTimes(1);
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(reload).toHaveBeenCalledTimes(2);

    unmount();
    setVisibility('visible');
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
