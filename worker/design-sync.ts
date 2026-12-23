// Synced designs: the rules for merging a browser's saved designs with the ones
// an account keeps. Pure, so the tests can run them; the Account object
// (accounts.ts) stores the rows and designs.ts answers /api/designs/sync.
//
// Each design wins by its latest change (up). A deletion leaves a tombstone, so
// a browser that still has the design can't bring it back, unless it changed
// the design after the deletion. Tombstones are dropped after TOMBSTONE_DAYS.

/** The most designs an account keeps, as many as a browser keeps (src/lib/saved-store.ts). */
export const MAX_DESIGNS = 60;
/** The largest design, as minified JSON. Real ones are 1 to 3 KB. */
export const MAX_DESIGN_BYTES = 16_384;
/** The largest sync request. */
export const MAX_SYNC_BYTES = 1_048_576;
export const TOMBSTONE_DAYS = 90;

/** A design as browsers send and receive it. d is the minified design. */
export interface DesignItem {
  id: string;
  name: string;
  d: unknown;
  at: number;
  up: number;
}

export interface Gone {
  id: string;
  up: number;
}

/** A stored row: d is JSON text, empty in a tombstone. */
export type DesignRow = {
  id: string;
  name: string;
  d: string;
  at: number;
  up: number;
  gone: number;
};

const ID = /^[A-Za-z0-9]{4,40}$/;
const DAY = 86_400_000;

/** A time no later than now: a browser whose clock runs fast can't win forever. */
const time = (v: unknown, now: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), now) : null);

/**
 * A sync request checked and tidied, or null when it isn't one. Drops what it
 * can't use rather than refusing all of it, except where the request as a whole
 * is wrong.
 */
export function cleanSync(raw: unknown, now: number): { account: string | null; items: DesignItem[]; gone: Gone[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { account?: unknown; items?: unknown; gone?: unknown };
  const items = r.items ?? [];
  const gone = r.gone ?? [];
  if (!Array.isArray(items) || !Array.isArray(gone) || items.length > MAX_DESIGNS * 2 || gone.length > MAX_DESIGNS * 4) return null;
  const out: DesignItem[] = [];
  for (const i of items as Record<string, unknown>[]) {
    if (!i || typeof i.id !== 'string' || !ID.test(i.id)) continue;
    if (!i.d || typeof i.d !== 'object' || Array.isArray(i.d)) continue;
    if (JSON.stringify(i.d).length > MAX_DESIGN_BYTES) continue;
    const at = time(i.at, now);
    const up = time(i.up, now) ?? at;
    if (!at || !up) continue;
    const name = typeof i.name === 'string' ? i.name.trim().slice(0, 60) : '';
    out.push({ id: i.id, name: name || 'Untitled', d: i.d, at, up: Math.max(up, at) });
  }
  const outGone: Gone[] = [];
  for (const g of gone as Record<string, unknown>[]) {
    const up = g && time(g.up, now);
    if (g && typeof g.id === 'string' && ID.test(g.id) && up) outGone.push({ id: g.id, up });
  }
  return { account: typeof r.account === 'string' ? r.account : null, items: out, gone: outGone };
}

/**
 * Merges a browser's changes into an account's rows. Answers the rows to write
 * (new or changed), the ids to delete (old tombstones) and the designs the
 * account now keeps, newest first.
 */
export function mergeDesigns(rows: DesignRow[], items: DesignItem[], gone: Gone[], now: number) {
  const by = new Map(rows.map((r) => [r.id, { ...r }]));
  const changed = new Set<string>();
  for (const i of items) {
    const had = by.get(i.id);
    if (had && had.up >= i.up) continue;
    by.set(i.id, { id: i.id, name: i.name, d: JSON.stringify(i.d), at: had && !had.gone ? had.at : i.at, up: i.up, gone: 0 });
    changed.add(i.id);
  }
  for (const g of gone) {
    const had = by.get(g.id);
    // A deletion wins a tie with a change.
    if (had && (had.gone || had.up > g.up)) continue;
    by.set(g.id, { id: g.id, name: '', d: '', at: 0, up: g.up, gone: 1 });
    changed.add(g.id);
  }
  // Past the most an account keeps, the oldest go, as they do in a browser.
  const live = [...by.values()].filter((r) => !r.gone).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  for (const r of live.slice(MAX_DESIGNS)) {
    by.set(r.id, { id: r.id, name: '', d: '', at: 0, up: now, gone: 1 });
    changed.add(r.id);
  }
  const drop: string[] = [];
  for (const r of by.values()) {
    if (r.gone && r.up < now - TOMBSTONE_DAYS * DAY) {
      drop.push(r.id);
      changed.delete(r.id);
    }
  }
  const designs: DesignItem[] = live.slice(0, MAX_DESIGNS).map((r) => ({ id: r.id, name: r.name, d: JSON.parse(r.d), at: r.at, up: r.up }));
  return { write: [...changed].map((id) => by.get(id)!), drop, designs };
}
