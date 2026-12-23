/**
 * Designs you saved, kept in this browser (saved-store.ts) and, while it is
 * signed in, in your account too (sync.ts). Stored minified, so they stay small
 * and pick up new defaults.
 */
import { minify, validate, type Design } from './schema';
import './schema-more';
// Designs here are validated without withWidgets: the options of every face must be known.
import './schema-faces';
import { readGone, readSaved, syncedAccount, writeGone, writeSaved, type Stored } from './saved-store';
import { pushSoon } from './sync';

export { onSavedChange, syncedAccount } from './saved-store';
export { syncSaved } from './sync';

export interface Saved {
  id: string;
  name: string;
  design: Design;
  at: number;
}

const asSaved = (s: Stored): Saved => ({ id: s.id, name: String(s.name || 'Untitled'), design: validate(s.d), at: Number(s.at) || 0 });

/** A change here: marked to send while signed in, and sent soon. */
function changed(s: Stored): Stored {
  return syncedAccount() ? { ...s, dirty: 1 } : s;
}

/** Newest first. */
export function listSaved(): Saved[] {
  return readSaved().map(asSaved);
}

export function saveDesign(name: string, design: Design): Saved {
  const now = Date.now();
  const s = changed({
    id: 's' + now.toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim().slice(0, 60) || 'Untitled',
    d: minify(design),
    at: now,
    up: now,
  });
  writeSaved([s, ...readSaved()]);
  pushSoon();
  return asSaved(s);
}

export function renameSaved(id: string, name: string) {
  const now = Date.now();
  writeSaved(readSaved().map((s) => (s.id === id ? changed({ ...s, name: name.trim().slice(0, 60) || s.name, up: now }) : s)));
  pushSoon();
}

export function deleteSaved(id: string) {
  writeSaved(readSaved().filter((s) => s.id !== id));
  if (syncedAccount()) {
    writeGone([...readGone().filter((g) => g.id !== id), { id, up: Date.now() }]);
    pushSoon();
  }
}

/** A name not yet used: "My clock", "My clock 2", … */
export function freshName(base = 'My clock'): string {
  const names = new Set(readSaved().map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}
