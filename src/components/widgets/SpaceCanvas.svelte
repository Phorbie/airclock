<!--
  A canvas for the space widgets, sharp at the screen's pixel density. It
  paints again when its size changes, when the theme's colors change (a probe
  with a 1 ms transition on them says so), and when `paint` is a new function:
  the widgets make a new one when what they show changes.
-->
<script module lang="ts">
  export type Paint = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dpr: number,
    /** Any CSS color, variables and color-mix included, as the browser computes it here. */
    color: (css: string) => string,
    font: string,
  ) => void;
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { resolveColor } from '../../lib/space/color';

  let { paint, label }: { paint: Paint; label: string } = $props();

  let canvas: HTMLCanvasElement;
  let probe: HTMLSpanElement;
  let size = $state({ w: 0, h: 0, dpr: 1 });
  let theme = $state(0);

  onMount(() => {
    const ro = new ResizeObserver(() => {
      // Twice the CSS pixels is plenty, and keeps a 4K screen's canvas small.
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (w !== size.w || h !== size.h || dpr !== size.dpr) size = { w, h, dpr };
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  });

  $effect(() => {
    const { w, h, dpr } = size;
    void theme;
    if (!w || !h) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    paint(ctx, w, h, dpr, (css) => resolveColor(probe, css), getComputedStyle(canvas).fontFamily);
  });
</script>

<div class="frame" role="img" aria-label={label}><canvas bind:this={canvas}></canvas></div>
<span class="watch" aria-hidden="true" ontransitionend={() => theme++}></span>
<span class="probe" aria-hidden="true" bind:this={probe}></span>

<style>
  .frame, canvas { display: block; width: 100%; height: 100%; }
  .watch, .probe { position: absolute; width: 0; height: 0; overflow: hidden; visibility: hidden; pointer-events: none; }
  .watch {
    color: var(--ink);
    background-color: var(--paper);
    border-color: var(--accent);
    outline-color: var(--muted);
    transition: color 1ms, background-color 1ms, border-color 1ms, outline-color 1ms;
  }
</style>
