<!--
  Tally: the hours, then the minutes, counted in strokes, every fifth struck
  through the four before it, as on a prison wall or a scorecard. The marks
  number each bundle (5, 10, 15) and name the rows.
-->
<script lang="ts">
  import { tally, tallyHour } from '../../../lib/tell';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, h12 } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  const PER_ROW = 6, SLOT = 15, GAP = 3.1;
  const L = $derived(marks ? 13 : 1);
  /** A steady wobble for stroke n, -1 to 1, so the strokes look drawn by hand and keep still. */
  const wob = (n: number) => {
    const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };

  interface Row { d: string; nums: { x: number; n: number }[]; y: number; h: number }
  /** Strokes for a count, `per` bundles a row, starting at `top`, each `h` tall. */
  function strokes(count: number, top: number, h: number, seed: number, rows: number): Row[] {
    const { fives, ones } = tally(count);
    const out: Row[] = [];
    for (let r = 0; r < rows; r++) out.push({ d: '', nums: [], y: top + r * (h + 10), h });
    const slots = [...Array(fives).fill(5), ...(ones ? [ones] : [])];
    slots.forEach((n, i) => {
      const row = out[Math.min(rows - 1, Math.floor(i / PER_ROW))];
      const x0 = L + (i % PER_ROW) * SLOT;
      for (let k = 0; k < Math.min(n, 4); k++) {
        const s = seed + i * 5 + k;
        const x = x0 + k * GAP;
        row.d += `M${(x + wob(s) * 0.45).toFixed(2)} ${(row.y + wob(s + 9) * 0.7).toFixed(2)}L${(x + wob(s + 3) * 0.45).toFixed(2)} ${(row.y + h + wob(s + 5) * 0.7).toFixed(2)}`;
      }
      if (n === 5) {
        const s = seed + i * 5 + 4;
        row.d += `M${(x0 - 1.6).toFixed(2)} ${(row.y + h * 0.78 + wob(s) * 0.8).toFixed(2)}L${(x0 + 3 * GAP + 1.6).toFixed(2)} ${(row.y + h * 0.22 + wob(s + 2) * 0.8).toFixed(2)}`;
        row.nums.push({ x: x0 + 1.5 * GAP, n: (i + 1) * 5 });
      }
    });
    return out;
  }

  const hours = $derived(strokes(tallyHour(t.h, h12), 2, 16, 0, 1));
  const minutes = $derived(strokes(t.mi, 31, 12, 100, 2));
  const W = $derived(L + PER_ROW * SLOT - 3);
</script>

<Reading {...props}>
  <svg class="tally" viewBox="0 0 {W} {marks ? 72 : 66}">
    {#each [...hours, ...minutes] as row, r (r)}
      <path class={['strokes', { hour: r === 0 }]} d={row.d} />
      {#if marks}
        {#each row.nums as n (n.n)}<text x={n.x} y={row.y + row.h + 5.6}>{n.n}</text>{/each}
      {/if}
    {/each}
    {#if marks}
      <text class="name" x="0" y={2 + 16 / 2 + 1.6}>h</text>
      <text class="name" x="0" y={31 + 6 + 1.6}>min</text>
    {/if}
  </svg>
</Reading>

<style>
  .tally { display: block; width: 4.4em; height: auto; overflow: visible; }
  .strokes { fill: none; stroke: var(--ink); stroke-width: 1.15; stroke-linecap: round; }
  .strokes.hour { stroke-width: 1.5; }
  text {
    fill: var(--muted);
    font-size: 4px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .name { text-anchor: start; font-size: 4.4px; }
</style>
