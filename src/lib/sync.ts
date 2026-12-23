/**
 * Synced designs: keeps this browser's saved designs in step with the account it
 * is signed in to, through /api/designs/sync (worker/designs.ts). Only a browser
 * that has signed in on the Account page syncs (adopt); any other makes no
 * request at all. Changes here are marked dirty and sent soon after; each sync
 * answers the account's whole list, which replaces this browser's, keeping
 * anything changed while the request was out.
 */
import {
  announce,
  readGone,
  readSaved,
  setSyncedAccount,
  syncedAccount,
  writeGone,
  writeSaved,
  type Stored,
} from './saved-store';

export type SyncResult = 'off' | 'synced' | 'signed-out' | 'failed';

let running: Promise<SyncResult> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const upOf = (s: Stored) => s.up ?? s.at;

/** Syncs now, or after the sync under way. */
export function syncSaved(): Promise<SyncResult> {
  if (!syncedAccount()) return Promise.resolve('off');
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let r: SyncResult;
    do {
      again = false;
      r = await once();
    } while (again && r === 'synced');
    running = null;
    return r;
  })();
  return running;
}

/** Syncs a moment after a change, so a few changes go together. */
export function pushSoon() {
  if (!syncedAccount()) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncSaved(), 800);
}

async function once(): Promise<SyncResult> {
  const account = syncedAccount();
  if (!account) return 'off';
  const items = readSaved()
    .filter((s) => s.dirty)
    .map((s) => ({ id: s.id, name: s.name, d: s.d, at: s.at, up: upOf(s) }));
  const gone = readGone();
  const sent = new Map(items.map((i) => [i.id, i.up]));
  const sentGone = new Set(gone.map((g) => `${g.id}:${g.up}`));
  let res: Response;
  try {
    res = await fetch('/api/designs/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account, items, gone }),
      cache: 'no-store',
    });
  } catch {
    return 'failed';
  }
  // Signed out here or everywhere, or signed in to another account: let go of its designs.
  if (res.status === 401 || res.status === 409) {
    forget();
    return 'signed-out';
  }
  // Accounts are off, or the account has no Plus (refunded): keep the designs, as this browser's own.
  if (res.status === 404 || res.status === 402) {
    detach();
    return 'off';
  }
  if (!res.ok) return 'failed';
  let j: { account?: string; designs?: Stored[] };
  try {
    j = await res.json();
  } catch {
    return 'failed';
  }
  if (!Array.isArray(j.designs) || syncedAccount() !== account) return 'failed';
  // What changed here while the request was out stays, and goes next time.
  const kept = readSaved().filter((s) => s.dirty && sent.get(s.id) !== upOf(s));
  const goneLeft = readGone().filter((g) => !sentGone.has(`${g.id}:${g.up}`));
  const skip = new Set([...kept.map((s) => s.id), ...goneLeft.map((g) => g.id)]);
  const list = [...kept, ...j.designs.filter((d) => d && typeof d.id === 'string' && !skip.has(d.id))].sort((a, b) => b.at - a.at);
  writeSaved(list);
  writeGone(goneLeft);
  announce();
  if (kept.length || goneLeft.length) again = true;
  return 'synced';
}

/**
 * This browser is signed in to an account (the Account page says so). The first
 * time, the designs saved here join the account; designs kept for another
 * account are let go first. Answers how many joined.
 */
export async function adopt(account: string): Promise<{ joined: number; result: SyncResult }> {
  const was = syncedAccount();
  let joined = 0;
  if (was !== account) {
    if (was) forget();
    const list = readSaved().map((s): Stored => ({ ...s, up: upOf(s), dirty: 1 }));
    joined = list.length;
    writeSaved(list);
    writeGone([]);
    setSyncedAccount(account);
  }
  return { joined, result: await syncSaved() };
}

/** Signed out: the account's designs leave this browser. They stay in the account. */
export function forget() {
  clearTimeout(timer);
  writeSaved([]);
  writeGone([]);
  setSyncedAccount(null);
  announce();
}

/** No account to sync with any more (deleted, or accounts off): keep the designs as this browser's own. */
export function detach() {
  clearTimeout(timer);
  writeSaved(readSaved().map(({ dirty: _, ...s }) => s));
  writeGone([]);
  setSyncedAccount(null);
  announce();
}
