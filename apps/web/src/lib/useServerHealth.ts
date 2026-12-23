import { useEffect, useState } from 'react';
import { CONNECTION_FAILED_EVENT } from './api';

export type ServerStatus = 'checking' | 'online' | 'offline';

interface HealthResponse {
  status: 'ok' | 'degraded';
}

/** A VPN that is not connected swallows requests instead of refusing them. */
const TIMEOUT_MS = 8000;
const RETRY_MS = 10_000;

/**
 * Asks the server how it is doing: at the start, when a request got no answer, and again and again until it is back.
 * Only this answer counts. A single failed request may have other reasons.
 */
export function useServerHealth(fetchImpl: typeof fetch = fetch): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('checking');
  const offline = status === 'offline';

  useEffect(() => {
    const unmounted = new AbortController();
    let running = false;

    async function check() {
      if (running || document.visibilityState === 'hidden') return;
      running = true;
      let ok = false;
      try {
        const res = await fetchImpl('/api/health', { signal: AbortSignal.any([unmounted.signal, AbortSignal.timeout(TIMEOUT_MS)]) });
        ok = res.ok && ((await res.json()) as HealthResponse).status === 'ok';
      } catch {
        // No answer in time, whatever the reason.
      }
      running = false;
      if (!unmounted.signal.aborted) setStatus(ok ? 'online' : 'offline');
    }

    const onSignal = () => void check();
    onSignal();
    window.addEventListener(CONNECTION_FAILED_EVENT, onSignal);
    window.addEventListener('online', onSignal);
    document.addEventListener('visibilitychange', onSignal);
    return () => {
      unmounted.abort();
      window.removeEventListener(CONNECTION_FAILED_EVENT, onSignal);
      window.removeEventListener('online', onSignal);
      document.removeEventListener('visibilitychange', onSignal);
    };
  }, [fetchImpl]);

  useEffect(() => {
    if (!offline) return;
    const interval = setInterval(() => window.dispatchEvent(new Event(CONNECTION_FAILED_EVENT)), RETRY_MS);
    return () => clearInterval(interval);
  }, [offline]);

  return status;
}
