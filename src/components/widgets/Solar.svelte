<!--
  The solar system, now: every planet at its true place around the sun, on
  evenly spaced orbits, seen from above or a little above the plane. "A day a
  second" runs it fast, with the date it has reached; previews, low power and
  reduced motion hold it at now.
-->
<script lang="ts">
  import { getContext, onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { reducedMotion } from '../../lib/motion';
  import { fmt } from '../../lib/time';
  import { drawOrrery } from '../../lib/space/orrery';
  import SpaceCanvas, { type Paint } from './SpaceCanvas.svelte';
  import type { SolarProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, edge, lowPower }: { p: SolarProps; edge: boolean; lowPower: boolean } = $props();
  const preview = getContext<boolean>('ac:preview') ?? false;

  const fast = $derived(p.speed === 'fast' && !(preview || lowPower || reducedMotion()));
  let start = $state(Date.now());
  onMount(() => ticker.use());
  $effect(() => {
    if (!fast) return;
    start = Date.now();
    return ticker.sweep();
  });

  // Real speed redraws once a minute (the moon moves half a degree an hour); fast, every frame.
  const t = $derived(fast ? start + Math.max(0, ticker.frame - start) * 86400 : Math.floor(ticker.now / 60_000) * 60_000);
  const day = fmt(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  const paint: Paint = $derived.by(() => {
    const at = t, inner = p.planets === 'inner', tilt = p.tilt ? 0.62 : 0, names = p.names;
    return (ctx, w, h, dpr, color, font) =>
      drawOrrery(ctx, w, h, at, { ink: color('var(--ink)'), muted: color('var(--muted)'), accent: color('var(--accent)') }, { tilt, inner, names, dpr, font });
  });
</script>

<div class={['solar', { edge, tilted: p.tilt }]}>
  <SpaceCanvas {paint} label="The solar system: the planets where they are around the sun" />
  {#if fast}<span class="date">{day.format(t)}</span>{/if}
</div>

<style>
  .solar { position: relative; width: 3.4em; height: 3.4em; }
  .solar.tilted { height: 2.3em; }
  .solar.edge { width: 15em; height: 15em; }
  .solar.edge.tilted { height: 10em; }
  .date {
    position: absolute;
    right: 0;
    bottom: 0;
    font-size: 0.1em;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .edge .date { font-size: 0.75em; }
</style>
