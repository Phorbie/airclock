<!--
  Fibonacci: squares of 1, 1, 2, 3 and 5 tile a rectangle. The warm squares
  add up to the hour, the cool ones to the minutes in fives, and a square
  split in both colors counts for both. Dots below count the minutes between
  fives. Most times can be shown several ways, and the picture picks a new one
  every five minutes. A 12-hour clock: the marks say am or pm.
-->
<script lang="ts">
  import { FIB, FIB_SQUARES, dayNumber, fibonacci } from '../../../lib/tell-math';
  import { inkOn, oklch } from '../../../lib/tell';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();

  // Warm and cool, told apart by most color-blind eyes too; a square counting for both is split.
  const HOUR = oklch(0.67, 0.19, 34);
  const MINUTE = oklch(0.67, 0.14, 245);
  const U = 10, G = 0.9;

  const five = $derived(Math.floor(t.mi / 5));
  const fib = $derived(fibonacci(t, dayNumber(t) * 288 + t.h * 12 + five));
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
  const H = $derived(marks ? 76 : 62);
</script>

<Reading {...props}>
  <svg class="fib" viewBox="0 0 {8 * U} {H}">
    {#each FIB_SQUARES as q, i (i)}
      {const s = $derived(fib.squares[i])}
      {const x = $derived(q.x * U + G / 2)}
      {const y = $derived(q.y * U + G / 2)}
      {const w = $derived(q.s * U - G)}
      <clipPath id="{id}-{i}"><rect {x} {y} width={w} height={w} rx="1" /></clipPath>
      <g clip-path="url(#{id}-{i})">
        <rect class="sq" {x} {y} width={w} height={w} fill={s === 0 ? 'var(--faint)' : s === 2 ? MINUTE : HOUR} />
        {#if s === 3}<polygon class="sq" points="{x + w},{y} {x + w},{y + w} {x},{y + w}" fill={MINUTE} />{/if}
      </g>
      {#if marks}
        <text class="n" x={x + 1.6} y={y + 4.4} style:fill={s === 0 ? 'var(--muted)' : inkOn(s === 2 ? MINUTE : HOUR)}>{FIB[i]}</text>
      {/if}
    {/each}
    {#each [0, 1, 2, 3] as k (k)}
      <circle class={['dot', { lit: k < fib.dots }]} cx={40 - 9 + k * 6} cy="56" r="1.9" />
    {/each}
    {#if marks}
      <rect x="0" y="66.6" width="4.4" height="4.4" rx="0.6" fill={HOUR} />
      <text x="6" y="70.4">hours</text>
      <rect x="22" y="66.6" width="4.4" height="4.4" rx="0.6" fill={MINUTE} />
      <text x="28" y="70.4">minutes × 5</text>
      <rect x="52" y="66.6" width="4.4" height="4.4" rx="0.6" fill={HOUR} />
      <polygon points="56.4,66.6 56.4,71 52,71" fill={MINUTE} />
      <text x="58.4" y="70.4">both</text>
      <text class="ap" x="80" y="57.6">{ap}</text>
      <text class="note" x="0" y="57.6">+1 min each</text>
    {/if}
  </svg>
</Reading>

<style>
  .fib { display: block; width: 4.2em; height: auto; overflow: visible; }
  .sq { transition: fill 700ms ease; }
  .dot { fill: var(--faint); transition: fill 400ms ease; }
  .dot.lit { fill: var(--ink); }
  text {
    fill: var(--muted);
    font-size: 4px;
    font-family: var(--font);
    font-variant-numeric: tabular-nums;
  }
  .n { font-size: 3.6px; }
  .ap, .note { font-size: 3.6px; }
  .ap { text-anchor: end; }
</style>
