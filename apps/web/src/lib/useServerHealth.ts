import { useEffect, useState } from 'react';

export type ServerStatus = 'checking' | 'online' | 'offline';

interface HealthResponse {
  status: 'ok' | 'degraded';
}

/** Polls the server health endpoint once on mount. */
export function useServerHealth(fetchImpl: typeof fetch = fetch): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetchImpl('/api/health', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return setStatus('offline');
        const body = (await res.json()) as HealthResponse;
        setStatus(body.status === 'ok' ? 'online' : 'offline');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setStatus('offline');
      });
    return () => controller.abort();
  }, [fetchImpl]);

  return status;
}
