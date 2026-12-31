import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * The data last seen, kept on the device so that the app shows something without a connection.
 * It belongs to one build, because the next one may expect other fields.
 */
const STORAGE_KEY = 'virage.snapshot';
const SAVE_DELAY_MS = 1000;
const MAX_AGE_MS = 30 * 86_400_000;

/** Logins, notifications and backups, which are only right from the server, and what is too large or put together from other data. */
const NOT_KEPT = new Set(['auth', 'backup', 'calendar', 'push', 'own-push', 'passkeys', 'access-keys', 'webhooks', 'logs']);
const isKept = (key: QueryKey) => !NOT_KEPT.has(String(key[0])) && !key.includes('compare') && !key.includes('dossier');

interface Snapshot {
  build: string;
  savedAt: number;
  entries: [key: QueryKey, data: unknown, updatedAt: number][];
}

/** The name of the start script contains a hash of the whole app. */
const buildId = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '';

function read(): Snapshot | undefined {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text === null) return undefined;
  const snapshot = JSON.parse(text) as Snapshot;
  return snapshot.build === buildId() ? snapshot : undefined;
}

/** When the data was last complete, as milliseconds; undefined if there is none. */
export const snapshotTime = () => read()?.savedAt;

export function restoreSnapshot(client: QueryClient) {
  for (const [key, data, updatedAt] of read()?.entries ?? []) client.setQueryData(key, data, { updatedAt });
  // Something may have changed since, even if it was saved a moment ago.
  void client.invalidateQueries({ refetchType: 'none' });
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Also stops data that is about to be saved. */
export function clearSnapshot() {
  clearTimeout(timer);
  timer = undefined;
  localStorage.removeItem(STORAGE_KEY);
}

function save(client: QueryClient) {
  const now = Date.now();
  const entries: Snapshot['entries'] = client
    .getQueryCache()
    .getAll()
    .filter(({ queryKey, state }) => isKept(queryKey) && state.data !== undefined && now - state.dataUpdatedAt < MAX_AGE_MS)
    .map(({ queryKey, state }) => [queryKey, state.data, state.dataUpdatedAt]);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ build: buildId(), savedAt: now, entries } satisfies Snapshot));
  } catch (error) {
    // The browser allows about 5 MB. An old snapshot would be worse than none.
    clearSnapshot();
    console.warn('The data does not fit on this device, so it is missing without a connection.', error);
  }
}

/** Saves shortly after new data has arrived, and at once when the app goes to the background. */
export function keepSnapshot(client: QueryClient): () => void {
  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    save(client);
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success' && !event.action.manual && isKept(event.query.queryKey)) timer ??= setTimeout(flush, SAVE_DELAY_MS);
  });
  document.addEventListener('visibilitychange', flush);
  return () => {
    clearTimeout(timer);
    timer = undefined;
    unsubscribe();
    document.removeEventListener('visibilitychange', flush);
  };
}
