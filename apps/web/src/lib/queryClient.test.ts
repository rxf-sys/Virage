import { QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './queryClient';

describe('createQueryClient', () => {
  it('shows several components what one of them has just loaded, and loads it again when the user comes back', async () => {
    const client = createQueryClient();
    client.mount();
    const queryFn = vi.fn(async () => 'data');
    const show = () => new QueryObserver(client, { queryKey: ['vehicles'], queryFn }).subscribe(() => undefined);
    show();
    await vi.waitFor(() => expect(client.getQueryData(['vehicles'])).toBe('data'));
    show();
    expect(queryFn).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    client.unmount();
  });

  it('loads everything on screen again after a change', async () => {
    const client = createQueryClient();
    const queryFn = vi.fn(async () => 'data');
    new QueryObserver(client, { queryKey: ['vehicles'], queryFn }).subscribe(() => undefined);
    await vi.waitFor(() => expect(client.getQueryData(['vehicles'])).toBe('data'));
    await client.invalidateQueries();
    expect(queryFn).toHaveBeenCalledTimes(2);
  });
});
