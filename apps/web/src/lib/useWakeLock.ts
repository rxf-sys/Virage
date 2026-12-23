import { useEffect } from 'react';

/** Keeps the screen on while the component is shown. Browsers without it, and phones low on battery, dim it as usual. */
export function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    async function acquire() {
      if (document.visibilityState !== 'visible') return;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (ended) await granted.release();
        else lock = granted;
      } catch (error) {
        console.warn('The screen may turn off', error);
      }
    }
    void acquire();
    // The browser gives it up whenever the page is hidden.
    document.addEventListener('visibilitychange', acquire);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, []);
}
