<!--
  Fills the center with its widgets. Widgets are measured in em (their size
  scales with font-size), so one measurement gives every candidate
  arrangement's size; the arrangement that allows the biggest type wins.
  Content changes (9:59 → 10:00) shrink at once but only grow past 3%, so the
  time does not breathe every minute. Measuring at one size and setting another
  can disagree by a rounding step; a size that flips back and forth from frame
  to frame settles on the smaller of the two, which always fits, and a long run
  of changes in quick succession stops.

  Sizes are watched through the page's one shared ResizeObserver (lib/sizes), so
  a screenful of previews all measure while the layout is fresh.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Widget } from '../lib/schema';
  import { watchSizes } from '../lib/sizes';

  let {
    widgets,
    fill,
    arrange,
    item,
  }: { widgets: Widget[]; fill: number; arrange: string; item: Snippet<[Widget]> } = $props();

  const GX = 0.42; // gap between widgets in a row, em
  const GY = 0.3; // gap between rows, em

  let box: HTMLDivElement;
  let size = $state(48);
  let cols = $state(1);
  let measured = $state(false);
  let last = { w: 0, h: 0, n: 0, fill: 0, arrange: '' };
  let flips = 0; // size reversals in a row, each within a few frames of the last
  let burst = 0; // changes in a row, each within a few frames of the last
  let retry: ReturnType<typeof setTimeout> | undefined;
  let retries = 0;
  let dir = 0;
  let changedAt = 0;

  const rows = $derived.by(() => {
    const out: Widget[][] = [];
    for (let i = 0; i < widgets.length; i += cols) out.push(widgets.slice(i, i + cols));
    return out;
  });

  function candidates(n: number): number[] {
    if (arrange === 'row') return [n];
    if (arrange === 'column') return [1];
    if (arrange === 'grid') return [Math.ceil(Math.sqrt(n))];
    return Array.from({ length: n }, (_, i) => n - i); // fewest rows first wins ties
  }

  function measure() {
    if (!box) return;
    const W = box.clientWidth;
    const H = box.clientHeight;
    const cells = Array.from(box.querySelectorAll<HTMLElement>('.fit-cell'));
    const n = widgets.length;
    if (!W || !H || cells.length !== n || !n) return;
    // Previews are scaled with transforms: undo that, keeping sub-pixel sizes.
    const k = box.getBoundingClientRect().width / box.offsetWidth || 1;
    const em = cells.map((c) => {
      const r = c.getBoundingClientRect();
      return { w: r.width / k / size, h: r.height / k / size };
    });
    // A cell still loading has no size yet; its ResizeObserver calls again when it has one.
    if (em.some((e) => !e.w || !e.h)) return;
    let best = 0;
    let bestCols = 1;
    for (const c of candidates(n)) {
      let totalW = 0;
      let totalH = 0;
      for (let i = 0; i < n; i += c) {
        const row = em.slice(i, i + c);
        totalW = Math.max(totalW, row.reduce((s, x) => s + x.w, 0) + (row.length - 1) * GX);
        totalH += Math.max(...row.map((x) => x.h)) + (i ? GY : 0);
      }
      const s = Math.min((W * fill) / totalW, (H * fill) / totalH);
      if (s > best * 1.0001) {
        best = s;
        bestCols = c;
      }
    }
    best = Math.max(6, Math.floor(best * 10) / 10);
    const layoutChanged =
      W !== last.w || H !== last.h || n !== last.n || fill !== last.fill || arrange !== last.arrange || bestCols !== cols;
    if (layoutChanged || best < size * 0.995 || best > size * 1.03) {
      const now = performance.now();
      const d = Math.sign(best - size);
      flips = d && d === -dir && now - changedAt < 100 ? flips + 1 : 0;
      // Two arrangements can also swap at one size (the 6px floor, a cell that sizes by
      // its container): every change re-runs this, so a long run of them stops here.
      burst = now - changedAt < 100 ? burst + 1 : 0;
      if (W !== last.w || H !== last.h) retries = 0;
      if (burst >= 24 && retries < 3) {
        // Measure again once things settle (fonts arriving can cause a run like this).
        clearTimeout(retry);
        retry = setTimeout(() => (retries++, measure()), 300);
      }
      if ((flips < 6 || best < size) && burst < 24) {
        size = best;
        cols = bestCols;
        dir = d;
        changedAt = now;
      }
    }
    last = { w: W, h: H, n, fill, arrange };
    measured = true;
  }

  $effect(() => {
    // Re-run when the widgets, the arrangement or the fill change. Observing
    // anew reports every size once, before the next paint, which measures.
    void widgets.length;
    void fill;
    void arrange;
    void rows;
    const els = [box, ...box.querySelectorAll('.fit-cell')];
    let stop = watchSizes(els, measure);
    let gone = false;
    // Fonts arriving resize the cells, which the observer reports. In case one
    // changes no size, watching anew once they are all in measures once more, in
    // the observer's batch (a measure from here would force a layout of its own).
    if (document.fonts?.status === 'loading')
      document.fonts.ready.then(() => {
        if (gone) return;
        stop();
        stop = watchSizes(els, measure);
      });
    return () => {
      gone = true;
      stop();
      clearTimeout(retry);
    };
  });
</script>

<div class="fit" bind:this={box}>
  <div class="fit-inner" style:font-size="{size}px" style:visibility={measured ? 'visible' : 'hidden'}>
    {#each rows as row, r (r)}
      <div class="fit-row" style:gap="0 {GX}em" style:margin-top={r ? `${GY}em` : null}>
        {#each row as w (w.id)}
          <div class="fit-cell" style:font-size="{w.size}em">{@render item(w)}</div>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .fit {
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  .fit-inner {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    width: max-content;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1;
  }
  .fit-row {
    display: flex;
    justify-content: center;
    align-items: center;
  }
  /* Flex gap arrived in Chrome 84 and Safari 14.1; the loader marks older ones .nogap. */
  :global(.nogap) .fit-row > :global(* + *) { margin-left: 0.42em; }
  .fit-cell {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    white-space: nowrap;
  }
</style>
