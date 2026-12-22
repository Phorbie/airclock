<!--
  1,440: every minute of the day as a square, 24 rows of 60. The minutes gone
  are lit, the current one blinks, the rest wait. The marks number the rows
  (hours) and the columns (minutes). Drawn with two patterns and four shapes,
  not 1,440 of them, so an old TV draws it as quickly as a new one.
-->
<script lang="ts">
  import { cellOf, minuteOfDay } from '../../../lib/tell';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower, h12 } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  // Cells 4 wide on a 5 pitch, with a little more room every 15 minutes and every 6 hours.
  const x = (col: number) => col * 5 + Math.floor(col / 15) * 2;
  const y = (row: number) => row * 5 + Math.floor(row / 6) * 2;
  const W = x(60) - 3, H = y(24) - 3;
  const TILE_W = x(15), TILE_H = y(6);
  const cells = Array.from({ length: 90 }, (_, i) => `M${(i % 15) * 5} ${Math.floor(i / 15) * 5}h4v4h-4z`).join('');

  const now = $derived(cellOf(minuteOfDay(t)));
  const L = $derived(marks ? 12 : 0), T = $derived(marks ? 9 : 0);
  const rowLabel = (r: number) => (h12 ? (r % 12 || 12) + (r < 12 ? 'a' : 'p') : String(r));
  const uid = 'mn' + Math.random().toString(36).slice(2, 8);
</script>

<Reading {...props}>
  <svg class="minutes" viewBox="{-L} {-T} {W + L} {H + T}">
    <defs>
      <pattern id="{uid}-u" width={TILE_W} height={TILE_H} patternUnits="userSpaceOnUse"><path class="unlit" d={cells} /></pattern>
      <pattern id="{uid}-l" width={TILE_W} height={TILE_H} patternUnits="userSpaceOnUse"><path class="lit" d={cells} /></pattern>
    </defs>
    <rect width={W} height={H} fill="url(#{uid}-u)" />
    {#if now.row}<rect width={W} height={y(now.row)} fill="url(#{uid}-l)" />{/if}
    {#if now.col}<rect y={y(now.row)} width={x(now.col)} height="4" fill="url(#{uid}-l)" />{/if}
    <rect class={['now', { still: lowPower }]} x={x(now.col)} y={y(now.row)} width="4" height="4" />
    {#if marks}
      {#each [0, 15, 30, 45] as c}<text x={x(c) + 2} y="-3">{c}</text>{/each}
      <text x={x(59) + 2} y="-3">59</text>
      {#each Array.from({ length: 24 }, (_, r) => r) as r}
        {#if r === now.row || (r % 3 === 0 && Math.abs(r - now.row) > 1)}
          <text class={['row', { here: r === now.row }]} x="-2.5" y={y(r) + 3.6}>{rowLabel(r)}</text>
        {/if}
      {/each}
    {/if}
  </svg>
</Reading>

<style>
  .minutes { display: block; width: 6.2em; height: auto; overflow: visible; }
  .unlit { fill: var(--faint); }
  .lit { fill: var(--ink); }
  .now { fill: var(--accent); animation: blink 1s steps(1, end) infinite; }
  .now.still { animation: none; }
  @keyframes blink {
    50% { opacity: 0.25; }
  }
  text {
    fill: var(--muted);
    font-size: 4.4px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .row { text-anchor: end; }
  .row.here { fill: var(--ink); }
  @media (prefers-reduced-motion: reduce) {
    .now { animation: none; }
  }
</style>
