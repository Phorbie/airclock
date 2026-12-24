/**
 * Fullscreen on and off, and the double tap that toggles it. Kept apart from
 * kiosk.ts so the F key works at once while kiosk mode loads only when on.
 * Safari before 16.4 (and so iPads before iPadOS 16.4) knows only the
 * webkit-prefixed names; iPhones cannot put a page fullscreen at all. Inside a
 * store app (lib/app.ts) the app already fills the screen, so none of it applies.
 */
import { currentApp } from './app';
type Doc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type Root = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = () => document as Doc;

export function isFullscreen() {
  return !!(document.fullscreenElement || doc().webkitFullscreenElement);
}

/**
 * Whether a fullscreen button would do anything here: not on an iPhone or in
 * a frame that forbids it, nor in a browser window or installed app that
 * already fills the screen (only the browser can leave that).
 */
export function canFullscreen() {
  if (currentApp()) return false;
  const d = doc();
  if (!(d.fullscreenEnabled || d.webkitFullscreenEnabled)) return false;
  return isFullscreen() || !matchMedia('(display-mode: fullscreen)').matches;
}

export async function toggleFullscreen() {
  if (currentApp()) return;
  const d = doc();
  const root = document.documentElement as Root;
  try {
    if (isFullscreen()) await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
    else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else await root.webkitRequestFullscreen?.();
  } catch {
    /* not allowed here */
  }
}

/** Calls `fn` whenever fullscreen starts or ends; returns the matching stop. */
export function onFullscreenChange(fn: () => void): () => void {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
  return () => {
    document.removeEventListener('fullscreenchange', fn);
    document.removeEventListener('webkitfullscreenchange', fn);
  };
}

/** Taps here are the controls' own, never the clock's. */
const CONTROLS = 'button, a, input, select, textarea, label, dialog, [role="dialog"], [role="toolbar"]';

/**
 * Toggles fullscreen on a double click or double tap on the clock itself, not
 * on a button or sheet. `first` sees each tap before that and may take it
 * (kiosk mode's first tap goes fullscreen). Returns the matching stop.
 */
export function doubleTapFullscreen(first?: () => boolean): () => void {
  let last = 0;
  const up = (e: PointerEvent) => {
    if (e.button > 0 || (e.target as Element).closest?.(CONTROLS)) return;
    if (first?.()) {
      last = 0;
      return;
    }
    if (e.timeStamp - last < 350) {
      last = 0;
      void toggleFullscreen();
    } else last = e.timeStamp;
  };
  addEventListener('pointerup', up);
  return () => removeEventListener('pointerup', up);
}
