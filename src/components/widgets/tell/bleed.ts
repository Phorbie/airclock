/**
 * Faces that cover the whole screen (Sand on the whole screen, Sunlit wall).
 * The face draws a layer inside a wrapper of its own; this attachment moves the
 * layer to the back of the stage, under every widget, and marks the stage so
 * the backdrop and weather (which the layer replaces) are hidden while it is
 * there. The wrapper stays where Svelte put it, so Svelte's own bookkeeping
 * is untouched; the layer is removed with the face.
 *
 * `kind` names the face, so CSS can do more for one kind (Sand writes the
 * other widgets in a deep shade of the sand, to read on it).
 */
export const bleed = (kind: string) => (node: HTMLElement) => {
  const stage = node.closest<HTMLElement>('.stage');
  if (!stage) return;
  stage.prepend(node);
  stage.dataset.bleed = kind;
  return () => {
    node.remove();
    if (!stage.querySelector(':scope > .bleed')) delete stage.dataset.bleed;
  };
};
