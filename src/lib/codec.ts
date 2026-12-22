/**
 * Links. A design travels in the URL one of two ways:
 *
 *   ?z=tokyo,nyc&fc=analog   quick params, applied on top of the default design
 *                            or of a preset (?p=analog&t=light)
 *   #d=…                     the whole design, deflated and base64url-encoded
 *
 * This module reads links; quick.ts applies quick params (loaded only for a
 * link with a query) and link.ts writes links (loaded when a design changes).
 */
import { validate, type Design, withWidgets } from './schema';
import { DEFAULT_DESIGN } from './default';

// ---------------------------------------------------------------------------
// Hash: the whole design
// ---------------------------------------------------------------------------

export function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}

export async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function decodeDesign(s: string): Promise<Design | null> {
  try {
    const bytes = await through(fromB64url(s), new DecompressionStream('deflate-raw'));
    const json = JSON.parse(new TextDecoder().decode(bytes));
    await withWidgets(json);
    return validate(json);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Quick params
// ---------------------------------------------------------------------------

/** Long names people may type, mapped to the short names links are written with. */
const LONG: Record<string, string> = {
  preset: 'p', tz: 'z', zone: 'z', zones: 'z', label: 'l', labels: 'l', labelstyle: 'ls',
  face: 'fc', hours: 'h', format: 'h', seconds: 's', blink: 'b', theme: 't', font: 'f',
  accent: 'ac', weather: 'w', units: 'u', date: 'd', logo: 'lg', kiosk: 'k',
  lowpower: 'lp', layout: 'ly', arrange: 'ly', size: 'sz', fill: 'sz', scale: 'gs',
  background: 'bk', mood: 'wx',
};

/** The order quick params are written in. */
export const ORDER = ['p', 'z', 'l', 'ls', 'fc', 'h', 's', 'b', 't', 'f', 'fg', 'bg', 'ac', 'bk', 'wx', 'w', 'u', 'd', 'lg', 'k', 'lp', 'ly', 'sz', 'gs'];

export type Quick = Map<string, string>;

/** Read quick params from a query string, long names folded onto short ones. */
export function readQuick(search: string): Quick {
  const q: Quick = new Map();
  const shortSeen = new Set<string>();
  for (const [rawKey, value] of new URLSearchParams(search)) {
    const lower = rawKey.toLowerCase();
    const key = LONG[lower] ?? lower;
    if (!ORDER.includes(key)) continue;
    // The short name wins when both are present.
    if (key === lower) shortSeen.add(key);
    else if (shortSeen.has(key)) continue;
    q.set(key, value.trim());
  }
  return q;
}

/** True when a link needs nothing more loaded to read: no #d= and no quick params. */
export const readsNow = (search: string, hash: string) => !hashPayload(hash) && !readQuick(search).size;

export function hashPayload(hash: string): string | null {
  const m = /^#?(?:.*&)?d=([A-Za-z0-9_-]+)/.exec(hash);
  return m ? m[1] : null;
}

export async function fromUrl(search: string, hash: string): Promise<Design> {
  const q = readQuick(search);
  const payload = hashPayload(hash);
  const base = payload ? await decodeDesign(payload) : null;
  if (!q.size) return base ?? validate(DEFAULT_DESIGN);
  // Quick params, and presets when one is named, load only for links that use them.
  const [{ applyQuick, fromQuick }, presets] = await Promise.all([
    import('./quick'),
    !base && q.has('p') ? import('./presets').then((m) => m.PRESETS) : [],
  ]);
  return base ? applyQuick(base, q) : fromQuick(q, presets);
}
