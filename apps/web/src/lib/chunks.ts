const RELOADED_KEY = 'virage.reloaded-at';
const RELOAD_PAUSE_MS = 60_000;

/** A part of the app could not be downloaded, usually because the server was updated while the page was open. */
export class ChunkLoadError extends Error {
  constructor(cause: unknown) {
    super('Ein Teil der App konnte nicht geladen werden.', { cause });
    this.name = 'ChunkLoadError';
  }
}

export const loadChunk = <T>(load: () => Promise<T>): Promise<T> =>
  load().catch((error: unknown) => {
    throw new ChunkLoadError(error);
  });

/** Whether reloading the page is worth a try: not again right after it did not help. */
export function mayReload(now = Date.now()): boolean {
  const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0);
  if (now - last < RELOAD_PAUSE_MS) return false;
  sessionStorage.setItem(RELOADED_KEY, String(now));
  return true;
}
