<!--
  Candle: a candle clock, lit at 12, with a ring for each hour. It burns down
  a ring an hour, so the first ring below the flame is the coming hour; the
  marks number the rings, notch the ten minutes between them and keep a faint
  outline of the wax already burned. A twelve-hour clock: the marks say am or pm.
-->
<script lang="ts">
  import { burned } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();

  // The wax from y = TOP (unburned) to y = BOTTOM, 9 wide either side of the middle.
  const TOP = 12, BOTTOM = 102, W = 9;
  const STEP = (BOTTOM - TOP) / 12;
  const top = $derived(TOP + burned(t) * (BOTTOM - TOP));
  const ringY = (k: number) => TOP + k * STEP;
  const RINGS = Array.from({ length: 11 }, (_, i) => i + 1);
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
  // Ten-minute notches below the flame.
  const notches = $derived(
    Array.from({ length: 72 }, (_, k) => k)
      .filter((k) => k % 6 !== 0 && TOP + (k / 6) * STEP > top + 0.6)
      .map((k) => `M${W - 2.6} ${(TOP + (k / 6) * STEP).toFixed(2)}H${W}`)
      .join(''),
  );
</script>

<Reading {...props}>
  <svg class="candle" viewBox={marks ? '-30 -16 60 134' : '-24 -16 48 128'}>
    <defs>
      <radialGradient id="{id}-glow">
        <stop offset="0" stop-color="#ffc46b" stop-opacity="0.55" />
        <stop offset="1" stop-color="#ffc46b" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="{id}-flame" cx="0.5" cy="0.72" r="0.62">
        <stop offset="0" stop-color="#fffbe8" />
        <stop offset="0.45" stop-color="#ffd36e" />
        <stop offset="1" stop-color="#ff8a2a" />
      </radialGradient>
    </defs>
    {#if marks}
      <!-- What has burned, as a faint outline. -->
      <path class="ghost" d="M{-W} {top}V{TOP}H{W}V{top}" />
    {/if}
    <circle cx="0" cy={top - 9} r="22" fill="url(#{id}-glow)" />
    <!-- The holder. -->
    <ellipse class="dish" cx="0" cy={BOTTOM + 1.5} rx="19" ry="3.6" />
    <rect class="dish" x="-6" y={BOTTOM + 3} width="12" height="5" rx="1" />
    <!-- The wax, its rings and a couple of drips. -->
    <rect class="wax" x={-W} y={top} width={2 * W} height={BOTTOM - top} />
    <rect class="wax" x={-W - 0.8} y={top} width="2.4" height={Math.min(9, BOTTOM - top)} rx="1.2" />
    <rect class="wax" x={W - 1.4} y={top} width="2.2" height={Math.min(5.5, BOTTOM - top)} rx="1.1" />
    {#each RINGS as k (k)}
      {#if ringY(k) > top + 0.6}<rect class="ring" x={-W} y={ringY(k) - 0.9} width={2 * W} height="1.8" />{/if}
    {/each}
    <ellipse class="pool" cx="0" cy={top} rx={W} ry="2.2" />
    {#if marks}<path class="notch" d={notches} />{/if}
    <!-- The wick and its flame. -->
    <path class="wick" d="M0 {top}v-4.5" />
    <g class={['flame', { still: lowPower }]} style:transform-origin="0px {top - 4}px">
      <path d="M0 {top - 19}C2.4 {top - 13} 4.4 {top - 10} 4.4 {top - 7.4}A4.4 4.4 0 0 1 -4.4 {top - 7.4}C-4.4 {top - 10} -2.4 {top - 13} 0 {top - 19}Z" fill="url(#{id}-flame)" />
    </g>
    {#if marks}
      {#each [0, ...RINGS, 12] as k (k)}
        <text class={['num', { gone: ringY(k) < top - 0.6 }]} x={-W - 4} y={ringY(k) + 1.7}>{k || 12}</text>
      {/each}
      <text class="ap" x="0" y={BOTTOM + 15}>{ap}</text>
    {/if}
  </svg>
</Reading>

<style>
  .candle { display: block; width: 1.9em; height: auto; overflow: visible; }
  .ghost { fill: none; stroke: var(--faint); stroke-width: 0.7; stroke-dasharray: 1.6 1.4; }
  .wax { fill: var(--ink); opacity: 0.9; }
  .pool { fill: var(--ink); opacity: 0.55; }
  .ring { fill: var(--accent); }
  .notch { fill: none; stroke: var(--paper); stroke-width: 0.6; opacity: 0.7; }
  .dish { fill: var(--muted); opacity: 0.55; }
  .wick { fill: none; stroke: var(--muted); stroke-width: 1; stroke-linecap: round; }
  .flame { animation: flicker 2.2s ease-in-out infinite alternate; }
  .flame.still { animation: none; }
  @keyframes flicker {
    0% { transform: scale(1, 1) rotate(0deg); }
    30% { transform: scale(0.94, 1.06) rotate(-2deg); }
    60% { transform: scale(1.04, 0.96) rotate(1.5deg); }
    100% { transform: scale(0.97, 1.04) rotate(-1deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .flame { animation: none; }
  }
  text {
    fill: var(--muted);
    font-size: 5px;
    font-family: var(--font);
    font-variant-numeric: tabular-nums;
  }
  .num { text-anchor: end; fill: var(--ink); }
  .num.gone { fill: var(--faint); }
  .ap { text-anchor: middle; font-size: 5.4px; }
</style>
