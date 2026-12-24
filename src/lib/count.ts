/**
 * Tells airclock.net that a screen is open, so we know how Air Clock is used:
 * once when it opens and once an hour while it stays open and in view. No
 * cookies and no ID: a ping is the kind of screen, its look, how long it has
 * been open and which store app it runs in, if any, which is the same for many screens (worker/stats.ts keeps counts per
 * hour). Not sent when the browser asks sites not to track it (Global Privacy
 * Control or Do Not Track), when /privacy turned it off on this device, or from
 * automated browsers such as our tests. Loaded a moment after the clock starts.
 */

import { currentApp } from './app';

/** Screens ping only some of the time when there are many; the server says how often. */
const RATE = 'ac:rate';
export const OFF = 'ac:count';

export type Device = 'tv' | 'computer' | 'tablet' | 'phone';

/** The kind of screen, from what the head loader found and the screen's size. */
export function deviceOf(tv: boolean, coarse: boolean, shortSide: number): Device {
  if (tv) return 'tv';
  if (coarse) return shortSide < 600 ? 'phone' : 'tablet';
  return 'computer';
}

/** The look in the address: its preset, or custom, or the plain default. */
export function lookOf(search: string, hash: string): string {
  const q = new URLSearchParams(search);
  const p = q.get('p')?.toLowerCase();
  if (p && /^[a-z0-9][a-z0-9-]{0,23}$/.test(p)) return p;
  return hash.startsWith('#d=') || [...q.keys()].some((k) => k !== 'tv' && k !== 'app') ? 'custom' : 'default';
}

function allowed(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (n.webdriver || n.globalPrivacyControl || n.doNotTrack === '1') return false;
  try {
    return localStorage.getItem(OFF) !== 'off';
  } catch {
    return false;
  }
}

/** Start counting this screen (a phone editing one counts once, as a remote); returns the stop. */
export function countScreen(remote: boolean): () => void {
  if (!allowed()) return () => {};
  const opened = Date.now();
  const app = currentApp();
  const old = !(window.OffscreenCanvas && CSS.supports?.('color', 'color-mix(in srgb,red 50%,blue)'));
  const send = (k: 'open' | 'hour' | 'remote') => {
    let r = 1;
    try {
      r = Number(localStorage.getItem(RATE)) || 1;
    } catch {}
    if (Math.random() >= r) return;
    const body = {
      k,
      d: deviceOf(document.documentElement.classList.contains('tv'), matchMedia('(pointer: coarse)').matches, Math.min(screen.width, screen.height)),
      l: lookOf(location.search, location.hash),
      h: Math.floor((Date.now() - opened) / 3600_000),
      r,
      v: old ? 1 : 0,
      ...(app ? { a: app } : {}),
    };
    fetch('/api/count', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true })
      .then((res) => (res.ok ? res.json() : null))
      .then((j: { rate?: number } | null) => {
        if (j && typeof j.rate === 'number') localStorage.setItem(RATE, String(j.rate));
      })
      .catch(() => {});
  };
  if (remote) {
    send('remote');
    return () => {};
  }
  send('open');
  const tick = setInterval(() => {
    if (!document.hidden) send('hour');
  }, 3600_000);
  return () => clearInterval(tick);
}
