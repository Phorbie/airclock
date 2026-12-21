<!--
  Day and night on a map of the world: the night side shaded with its
  twilight, city lights in the dark, the places under the sun and the moon,
  and a mark where the clock is. Painted again each minute.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { zoneTz } from '../../lib/time';
  import { placeOf } from '../../lib/days';
  import { drawEarth } from '../../lib/space/earth';
  import { isLight } from '../../lib/space/color';
  import SpaceCanvas, { type Paint } from './SpaceCanvas.svelte';
  import type { Zone } from '../../lib/schema';
  import type { EarthProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: EarthProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const here = $derived(p.here ? placeOf(zone, zoneTz(zone)) : undefined);
  const t = $derived(Math.floor(ticker.now / 60_000) * 60_000);

  const paint: Paint = $derived.by(() => {
    const at = t, spot = here, lights = p.lights, marks = p.marks;
    return (ctx, w, h, dpr, color) => {
      const light = isLight(color('var(--paper)'));
      drawEarth(
        ctx,
        w,
        h,
        at,
        {
          ocean: color(`color-mix(in srgb, color-mix(in srgb, var(--accent) 60%, #3d6fb0) ${light ? 14 : 26}%, var(--paper))`),
          land: color(`color-mix(in srgb, var(--ink) ${light ? 24 : 42}%, var(--paper))`),
          night: light ? 'rgb(20,28,48)' : 'rgb(0,2,10)',
          lights: '#ffd27a',
          accent: color('var(--accent)'),
          grid: color('color-mix(in srgb, var(--ink) 8%, var(--paper))'),
        },
        { lights, marks, here: spot, dpr },
      );
    };
  });
</script>

<div class={['earth', { edge }]}>
  <SpaceCanvas {paint} label="A map of the world showing where it is day and where it is night" />
</div>

<style>
  .earth { position: relative; width: 3.6em; height: 1.8em; border-radius: 0.05em; overflow: hidden; }
  .earth.edge { width: 17em; border-radius: 0.5em; }
</style>
