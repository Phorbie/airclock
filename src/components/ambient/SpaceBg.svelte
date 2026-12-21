<!--
  The space backgrounds drawn from real positions: the night sky over the
  clock's place, the solar system, and the Earth's day and night. Each is
  painted again once a minute. While moving is allowed, the brightest stars
  twinkle and the solar system turns slowly, a few frames a second; previews,
  low power and reduced motion hold them still. Nothing runs while the page is
  hidden or the screen sleeps.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import type { ThemeSettings } from '../../lib/schema';
  import type { Glint } from '../../lib/space/nightsky';
  const ticker = useTicker();

  let { kind, theme, coords, still }: { kind: string; theme: ThemeSettings; coords?: { lat: number; lon: number }; still: boolean } = $props();

  let el: HTMLDivElement;
  let base: HTMLCanvasElement;
  let top: HTMLCanvasElement;
  let probe: HTMLSpanElement;
  let size = $state({ w: 0, h: 0, dpr: 1 });
  const shown = getContext<(() => number) | undefined>('ac:scale') ?? (() => 1);
  const minute = $derived(Math.floor(ticker.now / 60_000));
  const lib = import('../../lib/space/backgrounds');

  $effect(() => ticker.use());
  $effect(() => {
    const ro = new ResizeObserver(() => {
      // Soft pictures: one and a half device pixels per CSS pixel is enough, and keeps a 4K canvas small.
      // A preview, shown far smaller than it is laid out, gets no more pixels than it shows.
      const dpr = Math.min(1.5, devicePixelRatio || 1) * shown();
      const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (w !== size.w || h !== size.h) size = { w, h, dpr };
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  $effect(() => {
    const { w, h, dpr } = size;
    const t = minute * 60_000;
    const where = coords ?? { lat: 40, lon: 0 };
    const k = kind;
    void [theme.accent, theme.lines];
    if (!w || !h) return;
    let stop = () => {};
    let gone = false;
    lib.then((m) => {
      if (gone) return;
      // The twinkle layer is only drawn on while moving.
      (base.width = w), (base.height = h);
      (top.width = still ? 1 : w), (top.height = still ? 1 : h);
      const ctx = base.getContext('2d');
      if (!ctx) return;
      const font = getComputedStyle(el).fontFamily;
      const accent = getComputedStyle(probe).color;
      if (k === 'nightsky') {
        const glints: Glint[] = m.drawNightSky(ctx, w, h, t, where.lat, where.lon, {
          lines: theme.lines !== 'off', names: theme.lines === 'names', dpr, font,
        });
        if (!still) stop = every(100, (now) => m.twinkle(top.getContext('2d')!, w, h, glints, now));
      } else if (k === 'orrery') {
        // The view circles once every twenty minutes.
        const draw = (now: number) => m.drawSolarBg(ctx, w, h, t, { accent, dpr, font, spin: (now / 1_200_000) * Math.PI * 2 });
        draw(Date.now());
        if (!still) stop = every(125, () => draw(Date.now()));
      } else if (k === 'earth') {
        m.drawEarthBg(ctx, w, h, t, { accent, dpr, here: coords });
      }
    });
    return () => {
      gone = true;
      stop();
    };
  });

  /** Calls `fn` every `ms` while the page is visible and awake. */
  function every(ms: number, fn: (now: number) => void) {
    const id = setInterval(() => {
      if (document.hidden || document.documentElement.dataset.sleep) return;
      fn(Date.now());
    }, ms);
    return () => clearInterval(id);
  }
</script>

<div class="space" bind:this={el}>
  <canvas bind:this={base}></canvas>
  <canvas bind:this={top}></canvas>
  <span class="probe" bind:this={probe}></span>
</div>

<style>
  .space { position: absolute; inset: 0; background: #02040b; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .probe { position: absolute; width: 0; height: 0; visibility: hidden; color: var(--accent-c, #7fa7ff); }
</style>
