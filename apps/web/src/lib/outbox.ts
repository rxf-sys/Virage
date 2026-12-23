import { useSyncExternalStore } from 'react';
import { api, ApiError, ConnectionError } from './api';
import { clearSnapshot } from './snapshot';
import type { FuelCreate, ServiceCreate } from './types';

/**
 * Entries made without a connection. They wait on the device until the server answers again. Every entry has its id from
 * the start, so the server stores it once even if its answer to the first try got lost.
 */
const STORAGE_KEY = 'virage.outbox';
const CHANGED_EVENT = 'virage:outbox-changed';

type Entry = { kind: 'fuel'; input: FuelCreate } | { kind: 'service'; input: ServiceCreate } | { kind: 'mileage'; input: { mileageKm: number } };

export type OutboxEntry = Entry & {
  id: string;
  vehicleId: string;
  /** Why the server refused it. */
  error?: string;
};

/** `crypto.randomUUID` is missing on pages without https. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

let parsed: { text: string | null; entries: OutboxEntry[] } = { text: null, entries: [] };

/** The same array until something changes. */
function readOutbox(): OutboxEntry[] {
  const text = localStorage.getItem(STORAGE_KEY);
  if (text !== parsed.text) parsed = { text, entries: text === null ? [] : (JSON.parse(text) as OutboxEntry[]) };
  return parsed.entries;
}

function writeOutbox(entries: OutboxEntry[]) {
  if (entries.length === 0) localStorage.removeItem(STORAGE_KEY);
  else {
    const text = JSON.stringify(entries);
    try {
      localStorage.setItem(STORAGE_KEY, text);
    } catch {
      // No space left. Entries matter more than the copy of what is on the server.
      clearSnapshot();
      localStorage.setItem(STORAGE_KEY, text);
    }
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

function send({ kind, id, vehicleId, input }: OutboxEntry): Promise<unknown> {
  switch (kind) {
    case 'fuel':
      return api.createFuel(vehicleId, { ...input, id });
    case 'service':
      return api.createService(vehicleId, { ...input, id });
    case 'mileage':
      return api.raiseMileage(vehicleId, input);
  }
}

/** Sends an entry, or keeps it for later if the server cannot be reached. */
export async function submitEntry(vehicleId: string, entry: Entry): Promise<void> {
  const item: OutboxEntry = { ...entry, id: newId(), vehicleId };
  try {
    await send(item);
  } catch (error) {
    if (!(error instanceof ConnectionError)) throw error;
    writeOutbox([...readOutbox(), item]);
  }
}

export const discardEntry = (id: string) => writeOutbox(readOutbox().filter((entry) => entry.id !== id));

let flushing: Promise<void> | undefined;

/** Sends what is waiting, one after the other. What the server refuses stays with the reason. */
export function flushOutbox(): Promise<void> {
  flushing ??= sendAll().finally(() => {
    flushing = undefined;
  });
  return flushing;
}

async function sendAll() {
  for (const entry of readOutbox()) {
    try {
      await send(entry);
    } catch (error) {
      const refused = error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401;
      // No connection, no login or a problem of the server: the next try may go through.
      if (!refused) return;
      writeOutbox(readOutbox().map((e) => (e.id === entry.id ? { ...e, error: error.message } : e)));
      continue;
    }
    discardEntry(entry.id);
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED_EVENT, listener);
  // Changes in other tabs.
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGED_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export const useOutbox = () => useSyncExternalStore(subscribe, readOutbox);
