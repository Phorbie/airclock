/**
 * Keep this screen on: a screen wake lock held while the page is visible,
 * let go in screen-off hours (Care sends "ac:sleep") and taken again after.
 * "Keep this screen on" is a setting of this device, not of the design, so a
 * shared link never carries it; kiosk mode holds the same lock. Inside a store
 * app (lib/app.ts) the app keeps the screen on instead, when the page asks.
 */
import { hasBridge, tellApp } from './app';

const KEY = 'ac:awake';

/** Whether this device keeps its screen on (set from the start screen or the launcher). */
export function wantsAwake(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setAwake(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {}
}

/** Browsers without the Wake Lock API (iOS before 16.4, older TVs) need the device's own setting. */
export const canKeepAwake = () => typeof navigator !== 'undefined' && ('wakeLock' in navigator || hasBridge());

/** Hold the screen on until the returned stop is called. */
export function holdAwake(root: HTMLElement = document.documentElement): () => void {
  if (hasBridge()) return holdThroughApp(root);
  let lock: { release(): Promise<void>; addEventListener?(t: string, f: () => void): void } | null = null;
  let stopped = false;
  const take = async () => {
    if (stopped || document.hidden || lock || root.dataset.sleep) return;
    try {
      lock = (await (navigator as any).wakeLock?.request('screen')) ?? null;
      lock?.addEventListener?.('release', () => (lock = null));
      if (stopped) void lock?.release();
    } catch {
      lock = null;
    }
  };
  const onVisible = () => void take();
  const onSleep = (e: Event) => void ((e as CustomEvent).detail ? lock?.release() : take());
  void take();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('ac:sleep', onSleep);
  return () => {
    stopped = true;
    void lock?.release();
    lock = null;
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('ac:sleep', onSleep);
  };
}

/**
 * The same, asked of the store app around the page. The launcher's switch and
 * kiosk mode can both hold it, so the app hears "on" while anyone holds it and
 * the screen isn't in its off hours.
 */
let holders = 0;
let asleep = false;
const tellAwake = () => tellApp({ t: 'awake', on: holders > 0 && !asleep });
const onAppSleep = (e: Event) => {
  asleep = !!(e as CustomEvent).detail;
  tellAwake();
};

function holdThroughApp(root: HTMLElement): () => void {
  if (holders++ === 0) {
    asleep = !!root.dataset.sleep;
    window.addEventListener('ac:sleep', onAppSleep);
  }
  tellAwake();
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--holders === 0) window.removeEventListener('ac:sleep', onAppSleep);
    tellAwake();
  };
}
