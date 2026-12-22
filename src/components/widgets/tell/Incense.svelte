<!--
  Incense: an incense seal, as old Chinese clocks burned. A trail of powder
  in twelve rows is lit at 12 and burns at an even pace, one row an hour, so
  the ember's row is the hour. The marks number the turns, where each hour
  begins, and set beads at the quarters. A twelve-hour clock: the marks say am or pm.
-->
<script lang="ts">
  import { emberAt, trail } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();

  const LEN = 100, GAP = 10, R = GAP / 2;
  const TR = trail(LEN, GAP);
  const s = $derived(emberAt(t));
  const burnt = $derived((s / 12) * TR.total);
  const ember = $derived(TR.at(s));
  const BEADS = Array.from({ length: 12 }, (_, k) => [0.25, 0.5, 0.75].map((q) => TR.at(k + q))).flat();
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
</script>

<Reading {...props}>
  <svg class="incense" viewBox="-18 -18 136 {marks ? 150 : 142}">
    <defs>
      <radialGradient id="{id}-ember">
        <stop offset="0" stop-color="#fff1c2" />
        <stop offset="0.35" stop-color="#ff9a3d" stop-opacity="0.9" />
        <stop offset="1" stop-color="#ff5a1f" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect class="box" x="-14" y="-14" width="128" height="134" rx="7" />
    <path class="ash" d={TR.d} style:stroke-dasharray="{burnt} {TR.total + 10}" />
    <path class="powder" d={TR.d} style:stroke-dasharray="{TR.total - burnt} {TR.total + 10}" style:stroke-dashoffset={-burnt} />
    {#if marks}
      {#each BEADS as b, i (i)}<circle class="bead" cx={b.x} cy={b.y} r="1.15" />{/each}
    {/if}
    <circle cx={ember.x} cy={ember.y} r="7" fill="url(#{id}-ember)" />
    <circle class="coal" cx={ember.x} cy={ember.y} r="1.9" />
    <path class={['smoke', { still: lowPower }]} d="M{ember.x} {ember.y - 3}c-3 -4 3 -7 0 -11s3 -7 0 -11" />
    {#if marks}
      <text class="num end" x={-R - 3} y={-R + 1.7}>12</text>
      {#each Array.from({ length: 12 }, (_, k) => k) as k (k)}
        {const at = $derived(TR.turn(k))}
        <text class={['num', { end: k % 2 === 1 }]} x={at.x + (k % 2 === 0 ? 3 : -3)} y={at.y + 1.7}>{k + 1}</text>
      {/each}
      <text class="ap" x="114" y="130">{ap}</text>
    {/if}
  </svg>
</Reading>

<style>
  .incense { display: block; width: 3.4em; height: auto; overflow: visible; }
  .box { fill: var(--ink); fill-opacity: 0.05; stroke: var(--muted); stroke-width: 0.7; }
  .powder { fill: none; stroke: var(--ink); stroke-width: 4.2; stroke-linecap: butt; stroke-linejoin: round; }
  .ash { fill: none; stroke: var(--muted); stroke-width: 2.4; opacity: 0.5; }
  .bead { fill: var(--paper); stroke: var(--muted); stroke-width: 0.4; }
  .coal { fill: #ffe2a3; }
  .smoke { fill: none; stroke: var(--muted); stroke-width: 0.8; stroke-linecap: round; opacity: 0.45; animation: rise 3.4s ease-in-out infinite; }
  .smoke.still { animation: none; }
  @keyframes rise {
    0% { transform: translateY(0); opacity: 0; }
    30% { opacity: 0.5; }
    100% { transform: translateY(-6px); opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .smoke { animation: none; }
  }
  text {
    fill: var(--muted);
    font-size: 5px;
    font-family: var(--font);
    font-variant-numeric: tabular-nums;
  }
  .num { fill: var(--ink); }
  .num.end { text-anchor: end; }
  .ap { text-anchor: end; font-size: 5.4px; }
</style>
