/**
 * Kiosk mode: keep the screen awake, hide the cursor when idle, go fullscreen
 * on the first tap, and toggle fullscreen on a double tap.
 */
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

/** Start kiosk behaviour; returns the matching stop. */
export function startKiosk(root: HTMLElement): () => void {
  let lock: { release(): Promise<void> } | null = null;
  const wake = async () => {
    if (document.hidden || lock) return;
    try {
      lock = await (navigator as any).wakeLock?.request('screen');
      (lock as any)?.addEventListener?.('release', () => (lock = null));
    } catch {
      lock = null;
    }
  };
  const onVisible = () => void wake();

  let idle: ReturnType<typeof setTimeout> | undefined;
  const hideCursor = () => root.classList.add('cursor-hidden');
  const onMove = () => {
    root.classList.remove('cursor-hidden');
    clearTimeout(idle);
    idle = setTimeout(hideCursor, 2500);
  };

  let first = true;
  let lastTap = 0;
  const onTap = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, a, input, select, [role="dialog"]')) return;
    if (first && !isFullscreen()) {
      first = false;
      void toggleFullscreen();
      lastTap = 0;
      return;
    }
    const now = e.timeStamp;
    if (now - lastTap < 350) {
      void toggleFullscreen();
      lastTap = 0;
    } else lastTap = now;
  };

  void wake();
  hideCursor();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onTap);
  return () => {
    void lock?.release();
    lock = null;
    clearTimeout(idle);
    root.classList.remove('cursor-hidden');
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onTap);
  };
}
