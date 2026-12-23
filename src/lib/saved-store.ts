/**
 * Where saved designs live in this browser (localStorage), as stored: no design
 * schema here, so the Account page can sync them without loading it. saved.ts
 * reads them as designs; sync.ts keeps them in step with an account.
 *
 *   ac:saved       the designs, newest first
 *   ac:saved-gone  designs deleted here, until the account hears of it
 *   ac:account     the account this browser's designs sync with, if any
 */

export interface Stored {
  id: string;
  name: string;
  /** The minified design. */
  d: unknown;
  /** When it was first saved. */
  at: number;
  /** When it last changed: saved, renamed. */
  up?: number;
  /** Changed here and not yet sent to the account. */
  dirty?: 1;
}

export interface Gone {
  id: string;
  up: number;
}

const KEY = 'ac:saved';
const GONE = 'ac:saved-gone';
const ACCOUNT = 'ac:account';
/** As many as an account keeps (worker/design-sync.ts). */
export const MAX = 60;
/** Sent on window when the saved designs change here, by sync or in another tab. */
export const CHANGED = 'ac:saved';

function get<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function set(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function readSaved(): Stored[] {
  const list = get<unknown>(KEY, []);
  return Array.isArray(list) ? list.filter((s) => s && typeof s.id === 'string') : [];
}

export function writeSaved(list: Stored[]) {
  set(KEY, list.slice(0, MAX));
}

export function readGone(): Gone[] {
  const list = get<unknown>(GONE, []);
  return Array.isArray(list) ? list.filter((g) => g && typeof g.id === 'string' && typeof g.up === 'number') : [];
}

export function writeGone(list: Gone[]) {
  set(GONE, list.length ? list.slice(-MAX * 4) : null);
}

/** The account this browser syncs designs with, or null when signed out (or never signed in). */
export function syncedAccount(): string | null {
  const a = get<unknown>(ACCOUNT, null);
  return typeof a === 'string' && a ? a : null;
}

export function setSyncedAccount(id: string | null) {
  set(ACCOUNT, id);
}

export function announce() {
  try {
    dispatchEvent(new Event(CHANGED));
  } catch {}
}

/** Calls back when the saved designs change: by sync here, or in another tab. Answers a stop function. */
export function onSavedChange(cb: () => void): () => void {
  const storage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) cb();
  };
  addEventListener(CHANGED, cb);
  addEventListener('storage', storage);
  return () => {
    removeEventListener(CHANGED, cb);
    removeEventListener('storage', storage);
  };
}
