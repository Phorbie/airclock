/**
 * Kiosk mode: keep the screen awake (except in screen-off hours, when Care
 * sends "ac:sleep"), hide the cursor when idle, go fullscreen on the first
 * tap, and toggle fullscreen on a double tap. Loaded only when kiosk mode is on.
 */
import { isFullscreen, toggleFullscreen } from './fullscreen';
import { holdAwake } from './awake';

/** Start kiosk behaviour; returns the matching stop. */
export function startKiosk(root: HTMLElement): () => void {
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

  const release = holdAwake(root);
  hideCursor();
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onTap);
  return () => {
    release();
    clearTimeout(idle);
    root.classList.remove('cursor-hidden');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onTap);
  };
}
