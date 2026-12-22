/**
 * Washing the whole screen in a face's color (Chroma, with or without its hex
 * code, with Color: Whole screen). The face marks its stage and gives it the
 * color and an ink that reads on it; CSS in Reading.svelte turns those into
 * the stage's paper and every widget's ink, and hides backgrounds that would
 * cover the color.
 * Custom properties of its own, so taking them away leaves the stage as the
 * design drew it.
 */
export function wash(from: Element | undefined, bg: string, ink: string): (() => void) | undefined {
  const stage = from?.closest<HTMLElement>('.stage');
  if (!stage) return;
  stage.dataset.wash = '';
  stage.style.setProperty('--wash-bg', bg);
  stage.style.setProperty('--wash-ink', ink);
  return () => {
    delete stage.dataset.wash;
    stage.style.removeProperty('--wash-bg');
    stage.style.removeProperty('--wash-ink');
  };
}
