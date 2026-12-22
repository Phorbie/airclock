<!--
  Chroma: the time as one color. The hour is the hue, twelve of them round
  the color wheel from red at 12; the minutes are the shade, deep on the
  hour and paler every five minutes. The marks are the twelve hour colors
  and the current hour's shades, each with a marker and a few numbers.
  With the hex code on it is Hex.svelte instead: 10:42:07 paints #104207.
-->
<script lang="ts">
  import { chromaColor, hourHue, inkOn, oklch, shadeLight, shadeStep } from '../../../lib/tell';
  import type { FaceProps } from '../faces';
  import Hex from './Hex.svelte';
  import Reading from './Reading.svelte';
  import { wash } from './wash';

  let props: FaceProps = $props();
  const { t, p } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const screen = $derived(p.wash === 'screen');

  const color = $derived(chromaColor(t.h, t.mi));
  const hour = $derived(t.h % 12);
  const step = $derived(shadeStep(t.mi));
  const hours = Array.from({ length: 12 }, (_, h) => oklch(0.66, 0.13, hourHue(h)));
  const shades = $derived(Array.from({ length: 12 }, (_, k) => oklch(shadeLight(k), 0.13, hourHue(hour))));

  let el = $state<SVGSVGElement>();
  $effect(() => (screen && !p.hex ? wash(el, color, inkOn(color)) : undefined));

  const SW = $derived(screen ? 0 : 70);
  const Y1 = $derived(SW ? SW + 8 : 6);
  const Y2 = $derived(Y1 + 21);
  const H = $derived(marks || screen ? Y2 + 16 : SW);
  const HOURS = ['12', '3', '6', '9'];
  const MINUTES = [':00', ':15', ':30', ':45'];
</script>

{#if p.hex}
  <Hex {...props} />
{:else}
<Reading {...props}>
  <svg class={['chroma', { screen }]} viewBox="0 0 120 {H}" bind:this={el}>
    {#if !screen}<rect class="swatch" width="120" height={SW} rx="9" fill={color} />{/if}
    {#if marks || screen}
      {#each hours as c, i}<rect x={i * 10} y={Y1} width="10" height="7" fill={c} />{/each}
      <polygon class="mark" points="{hour * 10 + 5},{Y1 - 0.6} {hour * 10 + 2},{Y1 - 4.4} {hour * 10 + 8},{Y1 - 4.4}" />
      <rect class="ring" x={hour * 10} y={Y1} width="10" height="7" />
      {#each HOURS as l, k}<text x={k * 30 + 5} y={Y1 + 13.5}>{l}</text>{/each}
      {#each shades as c, i}<rect x={i * 10} y={Y2} width="10" height="7" fill={c} />{/each}
      <polygon class="mark" points="{step * 10 + 5},{Y2 - 0.6} {step * 10 + 2},{Y2 - 4.4} {step * 10 + 8},{Y2 - 4.4}" />
      <rect class="ring" x={step * 10} y={Y2} width="10" height="7" />
      {#each MINUTES as l, k}<text x={k * 30 + 5} y={Y2 + 13.5}>{l}</text>{/each}
    {/if}
  </svg>
</Reading>
{/if}

<style>
  .chroma { display: block; width: 4.2em; height: auto; overflow: visible; }
  .chroma.screen { width: 5.4em; }
  .swatch { transition: fill 1.2s ease; stroke: var(--faint); stroke-width: 0.5; }
  .mark { fill: var(--ink); }
  .ring { fill: none; stroke: var(--ink); stroke-width: 1; }
  text {
    fill: var(--muted);
    font-size: 4.6px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
</style>
