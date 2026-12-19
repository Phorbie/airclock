<script lang="ts">
  import { ticker } from '../../lib/ticker.svelte';
  import { angles, type Parts } from '../../lib/time';

  let {
    t,
    seconds,
    sweep,
    dial,
    numerals,
    hands,
  }: { t: Parts; seconds: boolean; sweep: boolean; dial: boolean; numerals: boolean; hands: string } = $props();

  $effect(() => {
    if (seconds && sweep) return ticker.sweep();
  });

  const a = $derived(angles(t));
  // Seconds are the same in every zone, so the sweep reads the frame clock directly.
  const sec = $derived(seconds && sweep ? ((ticker.frame % 60000) / 1000) * 6 : t.s * 6);
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  const nums = Array.from({ length: 12 }, (_, i) => {
    const ang = ((i + 1) * 30 * Math.PI) / 180;
    return { n: i + 1, x: Math.sin(ang) * 69, y: -Math.cos(ang) * 69 };
  });
</script>

<svg class="analog" viewBox="-100 -100 200 200" role="img" aria-label="Analog clock">
  {#if dial}<circle class="ring" r="97" />{/if}
  {#each ticks as i}
    {#if i % 5 === 0}
      <line class="hour-tick" y1={numerals ? -91 : -90} y2={numerals ? -83 : -77} transform="rotate({i * 6})" />
    {:else}
      <line class="min-tick" y1="-90" y2="-86" transform="rotate({i * 6})" />
    {/if}
  {/each}
  {#if numerals}
    {#each nums as n}
      <text x={n.x} y={n.y} dy="0.35em">{n.n}</text>
    {/each}
  {/if}
  <g transform="rotate({a.hour})">
    {#if hands === 'arrow'}
      <line class="hand hour" y1="12" y2="-36" />
      <polygon class="tip" points="0,-56 -7.5,-34 7.5,-34" />
    {:else}
      <line class="hand hour" y1="12" y2="-50" />
    {/if}
  </g>
  <g transform="rotate({a.minute})">
    {#if hands === 'arrow'}
      <line class="hand minute" y1="14" y2="-62" />
      <polygon class="tip" points="0,-82 -6,-60 6,-60" />
    {:else}
      <line class="hand minute" y1="14" y2="-78" />
    {/if}
  </g>
  {#if seconds}
    <g class="second" transform="rotate({sec})">
      <line y1="22" y2="-86" />
      <circle r="4" />
    </g>
  {:else}
    <circle class="cap" r="4.5" />
  {/if}
</svg>

<style>
  .analog {
    display: block;
    width: 3em;
    height: 3em;
    overflow: visible;
  }
  :global(.edge) .analog { width: 4em; height: 4em; }
  .ring { fill: none; stroke: var(--muted); stroke-width: 1.6; opacity: 0.7; }
  .hour-tick { stroke: var(--ink); stroke-width: 3.2; stroke-linecap: round; }
  .min-tick { stroke: var(--muted); stroke-width: 1.1; stroke-linecap: round; opacity: 0.8; }
  text {
    fill: var(--ink);
    font-size: 17px;
    font-family: var(--font);
    font-weight: 400;
    text-anchor: middle;
    font-variant-numeric: lining-nums;
  }
  .hand { stroke: var(--ink); stroke-linecap: round; }
  .hour { stroke-width: 6.5; }
  .minute { stroke-width: 4.2; }
  .tip { fill: var(--ink); stroke: var(--ink); stroke-width: 1.5; stroke-linejoin: round; }
  .second line { stroke: var(--accent); stroke-width: 1.6; stroke-linecap: round; }
  .second circle { fill: var(--accent); }
  .cap { fill: var(--ink); }
</style>
