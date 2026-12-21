/**
 * One ResizeObserver for everything the page measures to lay itself out: the
 * auto-fit center, the stage's top and bottom bands, the editor's outlines.
 * Its callback runs each element's measure once, one after another, while the
 * layout is fresh; the sizes they set are written afterwards, when Svelte
 * applies its state. With an observer each, reads and writes took turns, and
 * every read laid the page out again: slow with a screen of previews, and on
 * an old TV or tablet very slow.
 */
const watchers = new WeakMap<Element, Set<() => void>>();
let observer: ResizeObserver | undefined;

/**
 * Calls `measure` whenever one of `elements` changes size, and once soon after
 * this call (before the next paint). Returns a function that stops it.
 */
export function watchSizes(elements: Iterable<Element>, measure: () => void): () => void {
  observer ??= new ResizeObserver((entries) => {
    const due = new Set<() => void>();
    for (const e of entries) watchers.get(e.target)?.forEach((f) => due.add(f));
    for (const f of due) f();
  });
  const ro = observer;
  const list = [...elements];
  for (const el of list) {
    let set = watchers.get(el);
    if (!set) watchers.set(el, (set = new Set()));
    set.add(measure);
    // Observing again reports the current size once, so every watcher measures soon.
    ro.observe(el);
  }
  return () => {
    for (const el of list) {
      const set = watchers.get(el);
      if (!set) continue;
      set.delete(measure);
      if (!set.size) {
        watchers.delete(el);
        ro.unobserve(el);
      }
    }
  };
}
