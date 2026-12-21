/** Fullscreen on and off. Kept apart from kiosk.ts so the F key works at once while kiosk mode loads only when on. */
export function isFullscreen() {
  return !!document.fullscreenElement;
}

export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    /* not allowed here (iOS Safari, iframes) */
  }
}
