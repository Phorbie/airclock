// Pairing codes, screen kinds and names: the small rules rooms (room.ts) and My
// screens (screens.ts) share. Pure, so the tests can run them.

/** Pairing codes: 8 characters of Crockford base 32 (no I, L, O or U). */
export const CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export const KINDS = ['tv', 'computer', 'tablet', 'phone'] as const;
export type Kind = (typeof KINDS)[number];
const KIND_NAMES: Record<Kind, string> = { tv: 'TV', computer: 'Computer', tablet: 'Tablet', phone: 'Phone' };

/** The longest design link a room passes on. */
export const LINK_MAX = 64 * 1024;
/** A design link as toUrl writes it: quick params, #d=, or nothing for the default. */
export const LINK = /^(?:[?#][\s\S]*)?$/;

/** A code as typed: any case, with dashes or spaces, I or L for 1 and O for 0 (as src/lib/pair.ts). */
export function readCode(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const c = typed.toUpperCase().replace(/[\s-]+/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  return CODE.test(c) ? c : null;
}

/** A name for a new screen: its kind, then "TV 2", "TV 3" if taken. */
export function screenName(taken: string[], kind: Kind | null): string {
  const base = kind ? KIND_NAMES[kind] : 'Screen';
  const names = new Set(taken);
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** A name as typed, tidied: one line, at most 40 characters. */
export const cleanName = (n: unknown) => (typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, 40) : '');
