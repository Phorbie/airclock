<!--
  A moving background drawn by a shader: flow, lava, waves, contours, a nebula
  or the Earth from orbit, in the design's colors. It renders small and is
  scaled up, moves at a few frames a second, holds one frame in previews, low
  power and with reduced motion, and pauses while hidden or asleep. Without
  WebGL it is a plain gradient.
-->
<script lang="ts">
  import type { ThemeSettings } from '../../lib/schema';
  import { live, still as frame, type Draw } from './gl';
  import { SCENES } from './shaders';

  let { kind, theme, still }: { kind: string; theme: ThemeSettings; still: boolean } = $props();

  const scene = $derived(SCENES[kind]);
  let el: HTMLDivElement;
  let probe: HTMLSpanElement;
  let canvas = $state<HTMLCanvasElement>();
  let failed = $state(false);

  // Any CSS color, as 0–255 red, green and blue, by painting one pixel.
  let px: CanvasRenderingContext2D | null = null;
  function rgb(css: string): number[] {
    px ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!px) return [0, 0, 0];
    px.clearRect(0, 0, 1, 1);
    px.fillStyle = '#000';
    px.fillStyle = css;
    px.fillRect(0, 0, 1, 1);
    return Array.from(px.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }

  $effect(() => {
    const s = scene;
    // Redraw when the design's colors change.
    void [theme.mode, theme.fg, theme.bg, theme.accent, theme.bg2];
    const cv = canvas;
    if (!s || !cv) return;
    // A still frame comes from the shared renderer; a moving one has its own.
    let paint: Draw | null;
    if (still) {
      const ctx = cv.getContext('2d', { alpha: false });
      paint = ctx && ((f, w, h, t, c) => frame(ctx, f, w, h, t, c));
    } else paint = live(cv);
    if (!paint) return void (failed = true);
    let colors: number[][] = [];
    const readColors = () => {
      const c = getComputedStyle(probe);
      colors = [c.backgroundColor, c.borderTopColor, c.borderBottomColor, c.color].map(rgb);
    };
    const size = () => {
      const k = Math.min(s.res, s.max / Math.max(1, el.clientWidth, el.clientHeight));
      const w = Math.max(16, Math.round(el.clientWidth * k));
      const h = Math.max(16, Math.round(el.clientHeight * k));
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
    };
    const t0 = performance.now();
    const draw = (now: number) => {
      if (!paint(s.frag, cv.width, cv.height, 40 + (now - t0) / 1000, colors)) failed = true;
    };
    readColors();
    size();
    draw(t0);
    if (still || failed) return;
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    ro.observe(el);
    let raf = 0;
    let last = t0;
    let colorsAt = t0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / s.fps - 2 || document.documentElement.dataset.sleep) return;
      last = now;
      // The theme can turn dark at sunset.
      if (now - colorsAt > 2000) {
        colorsAt = now;
        readColors();
      }
      draw(now);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });
</script>

<div
  class={['gen', { failed }]}
  bind:this={el}
  style:--g2={theme.bg2 ?? scene?.b}
  style:--g3={theme.accent ?? scene?.c}
>
  <span class="probe" bind:this={probe}></span>
  <!-- A canvas holds one kind of context: a new one when the background stops or starts moving. -->
  {#key still}<canvas bind:this={canvas}></canvas>{/key}
</div>

<style>
  .gen { position: absolute; inset: 0; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .failed canvas { display: none; }
  .failed { background: linear-gradient(160deg, var(--paper) 20%, color-mix(in srgb, var(--g2) 45%, var(--paper))); }
  .probe {
    position: absolute;
    width: 0;
    height: 0;
    visibility: hidden;
    color: var(--ink);
    background-color: var(--paper);
    border-top: 0 solid var(--g2);
    border-bottom: 0 solid var(--g3);
  }
</style>
