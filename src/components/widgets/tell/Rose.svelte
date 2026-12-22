<!--
  Polygon shaped as petals (until December 2026 the Rose face). The curve
  r = |cos(hθ/2)| has as many petals as the hour h. A pen draws it once round
  in the hour, from the petal at the top, so it points to the minutes. The
  marks number the petals and put a ring of 60 ticks round it.
-->
<script lang="ts">
  import { hour12, hourGone, pathOf, petalTips, polar, rose, roseReach } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  import Ticks from './Ticks.svelte';

  let props: FaceProps = $props();
  const { t, p } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  const R = 37;
  const n = $derived(hour12(t.h));
  const deg = $derived(hourGone(t) * 360);
  const whole = $derived(pathOf(rose(n, R), true));
  const drawn = $derived(pathOf(rose(n, R, deg)));
  const pen = $derived(polar(R * roseReach(n, deg), deg));
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
</script>

<Reading {...props}>
  <svg class="rose" viewBox={marks ? '-64 -64 128 128' : '-40 -40 80 80'}>
    <path class="petals" d={whole} />
    <path class="whole" d={whole} />
    <path class="drawn" d={drawn} />
    <circle class="pen" cx={pen.x} cy={pen.y} r="2" />
    {#if marks}
      {#each petalTips(n) as tip, k (k)}
        {const at = $derived(polar(R + 4.6, tip))}
        <text class="num" x={at.x} y={at.y + 1.6}>{k + 1}</text>
      {/each}
      <Ticks r={47} minute={t.mi} labels />
      <text class="ap" x="60" y="60">{ap}</text>
    {/if}
  </svg>
</Reading>

<style>
  .rose { display: block; width: 3.4em; height: auto; overflow: visible; }
  .petals { fill: var(--accent); opacity: 0.13; stroke: none; }
  .whole { fill: none; stroke: var(--faint); stroke-width: 1.3; stroke-linejoin: round; }
  .drawn { fill: none; stroke: var(--ink); stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
  .pen { fill: var(--accent); }
  text {
    fill: var(--muted);
    font-size: 4.4px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .ap { text-anchor: end; font-size: 5.4px; }
</style>
