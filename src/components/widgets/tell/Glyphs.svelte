<!--
  Glyphs: the time in an invented script. Each digit is a stave with twigs
  worth 1 and 2 on the right and 4 and 8 on the left, the upper one first,
  and the twigs a digit grows add up to it; zero is a lozenge. The marks set a
  key of all ten along the bottom.
-->
<script lang="ts">
  import { glyph } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, seconds, h12 } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  const d = $derived(digital(t, { h12, pad: true }));
  const groups = $derived([d.hh, d.mm, ...(seconds ? [d.ss] : [])].map((g) => [...g].map(Number)));
  const PITCH = 15, GROUP = 9;
  const width = $derived(groups.length * 2 * PITCH + (groups.length - 1) * GROUP - (PITCH - 12));
  const x0 = (g: number, i: number) => 6 + g * (2 * PITCH + GROUP) + i * PITCH;
  const KEY = 9.4;
  const view = $derived(Math.max(width + (d.ap ? 16 : 0), marks ? 10 * KEY + 2 : 0));
</script>

<Reading {...props}>
  <svg class="glyphs" viewBox="-2 -2 {view + 4} {marks ? 44 : 22}" style:width="{(view + 4) * 0.032}em">
    {#each groups as g, gi (gi)}
      {#each g as digit, i (i)}
        <g transform="translate({x0(gi, i)} 0)">
          {#each glyph(digit) as stroke (stroke)}<path class="stroke" d={stroke} />{/each}
        </g>
      {/each}
      {#if gi < groups.length - 1}
        {const cx = $derived(x0(gi, 1) + PITCH / 2 + GROUP / 2 + 1)}
        <circle class="sep" {cx} cy="5.5" r="1.1" />
        <circle class="sep" {cx} cy="11.5" r="1.1" />
      {/if}
    {/each}
    {#if d.ap}<text class="ap" x={width + 6} y="16">{d.ap}</text>{/if}
    {#if marks}
      <g class="key" transform="translate(0 25)">
        {#each Array.from({ length: 10 }, (_, k) => k) as k (k)}
          <g transform="translate({5 + k * KEY} 0) scale(0.5)">
            {#each glyph(k) as stroke (stroke)}<path class="stroke thin" d={stroke} />{/each}
          </g>
          <text class="kn" x={5 + k * KEY} y="15.5">{k}</text>
        {/each}
      </g>
    {/if}
  </svg>
</Reading>

<style>
  .glyphs { display: block; height: auto; overflow: visible; }
  .stroke { fill: none; stroke: var(--ink); stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .stroke.thin { stroke: var(--muted); stroke-width: 2.2; }
  .sep { fill: var(--muted); }
  text {
    fill: var(--muted);
    font-family: var(--font);
    font-variant-numeric: tabular-nums;
  }
  .ap { font-size: 5.4px; }
  .kn { font-size: 3.8px; text-anchor: middle; }
</style>
