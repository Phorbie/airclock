<!--
  Polygon: a shape with a corner for each hour, from a ring with one corner at
  1 and a lens at 2 to twelve corners at 12. Its outline is drawn round from
  the top corner as the minutes pass, so it closes on the hour. The marks
  number the corners and put a ring of 60 ticks round it for the minutes.
  Shaped as petals it is Rose.svelte instead: a petal for each hour.
-->
<script lang="ts">
  import { corners, hour12, hourGone, outline, pathOf, polar } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  import Rose from './Rose.svelte';
  import Ticks from './Ticks.svelte';

  let props: FaceProps = $props();
  const { t, p } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  const R = 34;
  const n = $derived(hour12(t.h));
  const f = $derived(hourGone(t));
  const whole = $derived(pathOf(outline(n, R, 1), n >= 3));
  const traced = $derived(outline(n, R, f));
  const pen = $derived(traced[traced.length - 1]);
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
</script>

{#if p.figure === 'petals'}
  <Rose {...props} />
{:else}
<Reading {...props}>
  <svg class="polygon" viewBox={marks ? '-62 -62 124 124' : '-40 -40 80 80'}>
    <path class="fill" d={whole} />
    <path class="whole" d={whole} />
    <path class="traced" d={pathOf(traced)} />
    {#each corners(n, R) as c, k (k)}
      <circle class="corner" cx={c.x} cy={c.y} r="2.7" />
      {#if marks}
        {const at = $derived(polar(R - 7.5, (360 * k) / n))}
        <text class="num" x={at.x} y={at.y + 1.8}>{k + 1}</text>
      {/if}
    {/each}
    <circle class="pen" cx={pen.x} cy={pen.y} r="2" />
    {#if marks}
      <Ticks r={43} minute={t.mi} labels />
      <text class="ap" x="60" y="60">{ap}</text>
    {/if}
  </svg>
</Reading>
{/if}

<style>
  .polygon { display: block; width: 3.4em; height: auto; overflow: visible; }
  .fill { fill: var(--accent); opacity: 0.12; stroke: none; }
  .whole { fill: none; stroke: var(--faint); stroke-width: 2.4; stroke-linejoin: round; }
  .traced { fill: none; stroke: var(--ink); stroke-width: 2.4; stroke-linejoin: round; stroke-linecap: round; }
  .corner { fill: var(--ink); }
  .pen { fill: var(--accent); }
  text {
    fill: var(--muted);
    font-size: 5px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .ap { text-anchor: end; font-size: 5.4px; }
</style>
