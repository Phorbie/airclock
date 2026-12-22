/**
 * Designs you saved, kept in this browser (localStorage). Stored minified, so
 * they stay small and pick up new defaults.
 */
import { minify, validate, type Design } from './schema';
import './schema-more';
// Designs here are validated without withWidgets: the options of every face must be known.
import './schema-faces';

export interface Saved {
  id: string;
  name: string;
  design: Design;
  at: number;
}

const KEY = 'ac:saved';
const MAX = 60;

interface Stored {
  id: string;
  name: string;
  d: unknown;
  at: number;
}

function read(): Stored[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((s) => s && typeof s.id === 'string') : [];
  } catch {
    return [];
  }
}

function write(list: Stored[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {}
}

/** Newest first. */
export function listSaved(): Saved[] {
  return read().map((s) => ({ id: s.id, name: String(s.name || 'Untitled'), design: validate(s.d), at: Number(s.at) || 0 }));
}

export function saveDesign(name: string, design: Design): Saved {
  const s: Stored = {
    id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim().slice(0, 60) || 'Untitled',
    d: minify(design),
    at: Date.now(),
  };
  write([s, ...read()]);
  return { id: s.id, name: s.name, design: validate(s.d), at: s.at };
}

export function renameSaved(id: string, name: string) {
  write(read().map((s) => (s.id === id ? { ...s, name: name.trim().slice(0, 60) || s.name } : s)));
}

export function deleteSaved(id: string) {
  write(read().filter((s) => s.id !== id));
}

/** A name not yet used: "My clock", "My clock 2", … */
export function freshName(base = 'My clock'): string {
  const names = new Set(read().map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}
