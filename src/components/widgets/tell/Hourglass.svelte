<!--
  Hourglass: the sand runs through once an hour and the glass turns over on
  the hour. Below it a band lights for each hour since 12. The marks draw
  lines on the lower glass at the quarters, numbered, with a notch every five
  minutes, and number the bands. A twelve-hour clock: the marks say am or pm.
-->
<script lang="ts">
  import { hourGone, sandAbove, sandBelow } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();

  // Each bulb narrows to a neck at y = 45: the upper from 6 to 43, the lower from 47 to 84.
  const HB = 37, UP = 43, LOW = 84, HW = 17;
  const f = $derived(hourGone(t));
  const above = $derived(sandAbove(f) * HB);
  const below = $derived(sandBelow(f) * HB);
  const level = (q: number) => LOW - sandBelow(q) * HB;
  /** The lower bulb's half width at a height. */
  const halfAt = (y: number) => 2 + ((y - 47) / HB) * (HW - 2);
  const fives = Array.from({ length: 11 }, (_, k) => (k + 1) / 12).filter((q) => Math.abs(q * 4 - Math.round(q * 4)) > 1e-9);
  const gone = $derived(t.h % 12);
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);

  // Turn the glass over when the hour changes while it is on screen.
  let turning = $state(false);
  let lastHour = -1;
  $effect(() => {
    const h = t.h;
    if (lastHour !== -1 && h !== lastHour && !lowPower) turning = true;
    lastHour = h;
  });
</script>

<Reading {...props}>
  <svg class="hourglass" viewBox={marks ? '-30 -2 64 120' : '-26 -2 52 112'}>
    <clipPath id="{id}-up"><path d="M{-HW} 6H{HW}L2 {UP}V45H-2V{UP}Z" /></clipPath>
    <clipPath id="{id}-low"><path d="M-2 45H2V47L{HW} {LOW}H{-HW}L-2 47Z" /></clipPath>
    <g class={['glass', { turning }]} onanimationend={() => (turning = false)}>
      <rect class="frame" x="-23" y="0" width="46" height="4.5" rx="1.2" />
      <rect class="frame" x="-23" y="85.5" width="46" height="4.5" rx="1.2" />
      <rect class="post" x="-21.5" y="4" width="1.8" height="82" />
      <rect class="post" x="19.7" y="4" width="1.8" height="82" />
      <!-- Sand above, sand below with a little heap under the stream, and the stream. -->
      <g clip-path="url(#{id}-up)"><rect class="sand" x={-HW} y={UP - above} width={2 * HW} height={above + 2} /></g>
      <g clip-path="url(#{id}-low)">
        <rect class="sand" x={-HW} y={LOW - below} width={2 * HW} height={below} />
        {#if f > 0.005 && f < 0.995}
          <path class="sand" d="M-5 {LOW - below + 0.2}L0 {LOW - below - 2.2}L5 {LOW - below + 0.2}Z" />
        {/if}
      </g>
      {#if f > 0.005 && f < 0.995}
        <path class={['stream', { still: lowPower }]} d="M0 44V{LOW - below - 1}" />
      {/if}
      <path class="bulb" d="M{-HW} 6H{HW}L2 {UP}V47L{HW} {LOW}H{-HW}L-2 47V{UP}Z" />
      {#if marks}
        {#each [0.25, 0.5, 0.75] as q (q)}
          <path class="quarter" d="M{-halfAt(level(q))} {level(q)}H{halfAt(level(q))}" />
          <text class="q" x="24" y={level(q) + 1.6}>{q * 60}</text>
        {/each}
        {#each fives as q (q)}
          <path class="five" d="M{halfAt(level(q)) - 2.4} {level(q)}H{halfAt(level(q))}" />
        {/each}
      {/if}
    </g>
    <!-- A band for each hour since 12, in two rows of six. -->
    {#each Array.from({ length: 12 }, (_, k) => k) as k (k)}
      {const x = $derived(-21 + (k % 6) * 7.4)}
      {const y = $derived(95 + Math.floor(k / 6) * (marks ? 9.5 : 6))}
      <rect class={['band', { lit: k < gone }]} {x} {y} width="5.6" height="3.4" rx="1" />
      {#if marks}<text class="bn" x={x + 2.8} y={y + 7.4}>{k + 1}</text>{/if}
    {/each}
    {#if marks}<text class="ap" x="24" y="101">{ap}</text>{/if}
  </svg>
</Reading>

<style>
  .hourglass { display: block; width: 2.3em; height: auto; overflow: visible; }
  .glass { transform-origin: 0 45px; }
  .glass.turning { animation: turn 1.6s cubic-bezier(0.5, 0, 0.3, 1); }
  @keyframes turn {
    from { transform: rotate(-180deg); }
    to { transform: rotate(0deg); }
  }
  .frame, .post { fill: var(--muted); opacity: 0.8; }
  .bulb { fill: var(--ink); fill-opacity: 0.05; stroke: var(--muted); stroke-width: 0.8; stroke-linejoin: round; }
  .sand { fill: var(--accent); }
  .stream { fill: none; stroke: var(--accent); stroke-width: 0.9; stroke-dasharray: 1.2 0.9; animation: fall 0.6s linear infinite; }
  .stream.still { animation: none; }
  @keyframes fall {
    to { stroke-dashoffset: -2.1; }
  }
  .quarter { fill: none; stroke: var(--ink); stroke-width: 0.5; stroke-dasharray: 1.2 1; opacity: 0.6; }
  .five { fill: none; stroke: var(--ink); stroke-width: 0.45; opacity: 0.5; }
  .band { fill: var(--faint); }
  .band.lit { fill: var(--ink); }
  text {
    fill: var(--muted);
    font-family: var(--font);
    font-variant-numeric: tabular-nums;
  }
  .q { font-size: 4.6px; }
  .bn { font-size: 3.6px; text-anchor: middle; }
  .ap { font-size: 5px; }
  @media (prefers-reduced-motion: reduce) {
    .glass.turning, .stream { animation: none; }
  }
</style>
