/**
 * Kiosk mode: keep the screen awake (except in screen-off hours, when Care
 * sends "ac:sleep"), hide the cursor when idle, go fullscreen on the first
 * tap, and toggle fullscreen on a double tap. Loaded only when kiosk mode is on.
 */
import { doubleTapFullscreen, isFullscreen, toggleFullscreen } from './fullscreen';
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

  // The first tap on the clock goes fullscreen; after that a double tap toggles it.
  let first = true;
  const stopTaps = doubleTapFullscreen(() => {
    if (!first || isFullscreen()) return false;
    first = false;
    void toggleFullscreen();
    return true;
  });

  const release = holdAwake(root);
  hideCursor();
  window.addEventListener('pointermove', onMove);
  return () => {
    release();
    clearTimeout(idle);
    root.classList.remove('cursor-hidden');
    window.removeEventListener('pointermove', onMove);
    stopTaps();
  };
}
