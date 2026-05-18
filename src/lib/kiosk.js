/**
 * Kiosk helpers: wake lock, fullscreen, cursor hiding, double-tap to toggle.
 *
 * All APIs degrade gracefully on browsers that don't support them. The wake
 * lock in particular is re-acquired after visibility changes (the browser
 * drops it on tab-hide).
 */

let wakeLock = null;

export async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return false;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    document.addEventListener('visibilitychange', async () => {
      if (wakeLock !== null && document.visibilityState === 'visible') {
        try { wakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}
      }
    });
    return true;
  } catch (_) {
    return false;
  }
}

export async function toggleFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement) {
    if (el.requestFullscreen) await el.requestFullscreen();
  } else {
    if (document.exitFullscreen) await document.exitFullscreen();
  }
}

/**
 * Hide the cursor after `idleMs` of mouse inactivity. Show it again on move.
 */
export function autoHideCursor(idleMs = 2000) {
  let timer = null;
  const show = () => { document.body.style.cursor = ''; };
  const hide = () => { document.body.style.cursor = 'none'; };
  const reset = () => {
    show();
    clearTimeout(timer);
    timer = setTimeout(hide, idleMs);
  };
  window.addEventListener('mousemove', reset);
  reset();
  return () => {
    window.removeEventListener('mousemove', reset);
    clearTimeout(timer);
    show();
  };
}
