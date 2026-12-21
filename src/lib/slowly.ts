/**
 * Plays an element's slow CSS animations (those longer than ten seconds) at a
 * few frames a second instead of every display frame. Drifting clouds, fog and
 * aurora move less than a pixel a frame, so nothing looks different, but the
 * screen is redrawn 8 times a second instead of 60. Nothing moves while the
 * page is hidden or the screen is asleep. Returns a function that stops it.
 */
export function slowly(root: Element, fps = 8): () => void {
  // Before Chrome 84 and Safari 13.1 the animations simply run at the display's rate.
  if (!root.getAnimations) return () => {};
  const step = 1000 / fps;
  const id = setInterval(() => {
    if (document.hidden || document.documentElement.dataset.sleep) return;
    for (const a of root.getAnimations({ subtree: true })) {
      const d = a.effect?.getComputedTiming().duration;
      if (typeof d !== 'number' || d < 10000) continue;
      if (a.playState !== 'paused') a.pause();
      a.currentTime = (Number(a.currentTime) || 0) + step;
    }
  }, step);
  return () => clearInterval(id);
}
