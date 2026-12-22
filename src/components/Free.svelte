<!--
  A free layout: each widget in its own box on a GRID × GRID grid over the
  screen (inside its margins), its content fitted to the box. A box against
  the left or right edge holds its content against that edge. Later widgets
  draw over earlier ones. On a screen of another shape the grid stretches,
  or, with "keep shape", keeps the shape it was made on, centered.
  Loaded only for designs laid out freely.
-->
<script lang="ts">
  import { GRID, type Design, type Widget as W, type Zone } from '../lib/schema';
  import { alignOf, boxOf } from '../lib/layout';
  import { watchSizes } from '../lib/sizes';
  import Fit from './Fit.svelte';
  import Widget from './Widget.svelte';

  let { design, firstZone, several }: { design: Design; firstZone: Zone; several: boolean } = $props();

  let outer: HTMLDivElement;
  let ow = $state(0);
  let oh = $state(0);
  $effect(() =>
    watchSizes([outer], () => {
      ow = outer.clientWidth;
      oh = outer.clientHeight;
    }),
  );
  // Keep shape: the largest box of the layout's own shape that fits, centered.
  const kept = $derived.by(() => {
    if (design.display.frame !== 'keep' || !ow || !oh) return null;
    const s = design.display.shape;
    return ow / oh > s ? { w: oh * s, h: oh } : { w: ow, h: ow / s };
  });
</script>

<div class="free-outer" bind:this={outer}>
  <div
    class="free"
    style:grid-template="repeat({GRID}, minmax(0, 1fr)) / repeat({GRID}, minmax(0, 1fr))"
    style:width={kept ? kept.w + 'px' : null}
    style:height={kept ? kept.h + 'px' : null}
  >
    {#each design.widgets as w (w.id)}
      {const b = $derived(boxOf(w))}
      {const [ax, ay] = $derived(alignOf(b))}
      <div class="cell h-{ax} v-{ay}" style:grid-area="{b[1] + 1} / {b[0] + 1} / span {b[3]} / span {b[2]}">
        <Fit widgets={[w]} fill={0.96} arrange="row">
          {#snippet item(w: W)}
            <Widget {w} edge={false} {firstZone} {several} lowPower={design.display.lowPower} kiosk={design.display.kiosk} />
          {/snippet}
        </Fit>
      </div>
    {/each}
  </div>
</div>

<style>
  .free-outer {
    grid-row: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 0;
  }
  .free {
    display: grid;
    width: 100%;
    height: 100%;
  }
  .cell {
    position: relative;
    min-width: 0;
    min-height: 0;
  }
  /* Against an edge: the content's box moves to it, and its lines line up on that side. */
  .h-start :global(.fit-inner) { left: 0; align-items: flex-start; text-align: left; }
  .h-end :global(.fit-inner) { left: 100%; align-items: flex-end; text-align: right; }
  .h-start :global(.fit-cell) { align-items: flex-start; }
  .h-end :global(.fit-cell) { align-items: flex-end; }
  .v-start :global(.fit-inner) { top: 0; }
  .v-end :global(.fit-inner) { top: 100%; }
  .h-start.v-start :global(.fit-inner) { translate: 0 0; }
  .h-start.v-center :global(.fit-inner) { translate: 0 -50%; }
  .h-start.v-end :global(.fit-inner) { translate: 0 -100%; }
  .h-center.v-start :global(.fit-inner) { translate: -50% 0; }
  .h-center.v-end :global(.fit-inner) { translate: -50% -100%; }
  .h-end.v-start :global(.fit-inner) { translate: -100% 0; }
  .h-end.v-center :global(.fit-inner) { translate: -100% -50%; }
  .h-end.v-end :global(.fit-inner) { translate: -100% -100%; }
</style>
