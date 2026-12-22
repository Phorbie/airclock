<!--
  Ouroboros: a serpent circles the dial. Its head points to the hour, as an
  hour hand would, and its body grows a scale a minute behind it, banded every
  five, so at :59 it almost bites its tail and on the hour it begins again.
  The marks number the hours round the ring and the bands along the body.
-->
<script lang="ts">
  import { bodyOf, headAt, polar } from '../../../lib/tell-shape';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  const R = 40, THICK = 7.4, THIN = 2.2;
  const head = $derived(headAt(t));
  const body = $derived(bodyOf(t));
  const tail = $derived(head - body);

  /** The body as a band that tapers from the head back to the tail. */
  const shape = $derived.by(() => {
    const end = head - 3;
    const len = end - tail;
    if (len <= 0.5) return '';
    const steps = Math.max(2, Math.ceil(len / 2));
    const outer: string[] = [], inner: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = tail + (len * i) / steps;
      const w = (THIN + (THICK - THIN) * Math.sqrt(i / steps)) / 2;
      const o = polar(R + w, a), n = polar(R - w, a);
      outer.push(`${o.x.toFixed(2)} ${o.y.toFixed(2)}`);
      inner.unshift(`${n.x.toFixed(2)} ${n.y.toFixed(2)}`);
    }
    return `M${outer.join('L')}L${inner.join('L')}Z`;
  });
  /** A line across the body for each whole minute, counted from the tail. */
  const scales = $derived.by(() => {
    let thin = '', thick = '';
    for (let k = 1; k * 6 < body - 4; k++) {
      const a = tail + k * 6;
      const w = (THIN + (THICK - THIN) * Math.sqrt((a - tail) / Math.max(1, head - 3 - tail))) / 2 + 0.2;
      const o = polar(R + w, a), n = polar(R - w, a);
      const seg = `M${o.x.toFixed(2)} ${o.y.toFixed(2)}L${n.x.toFixed(2)} ${n.y.toFixed(2)}`;
      if (k % 5 === 0) thick += seg;
      else thin += seg;
    }
    return { thin, thick };
  });
  const tailEnd = $derived(polar(R, tail));
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);
</script>

<Reading {...props}>
  <svg class="ouroboros" viewBox={marks ? '-60 -60 120 120' : '-48 -48 96 96'}>
    <circle class="track" r={R} />
    {#if shape}
      <path class="body" d={shape} />
      <circle class="body" cx={tailEnd.x} cy={tailEnd.y} r={THIN / 2} />
      <path class="scale" d={scales.thin} />
      <path class="scale band" d={scales.thick} />
    {/if}
    <g transform="rotate({head}) translate(0 {-R})">
      <path class={['tongue', { still: lowPower }]} d="M6.6 0H10.2L11.8 -1.3M10.2 0L11.8 1.3" />
      <path class="head" d="M-5 -3.8C-1 -5.6 3.6 -4.6 6.4 -1.5Q7.6 0 6.4 1.5C3.6 4.6 -1 5.6 -5 3.8Z" />
      <circle class="eye" cx="2.6" cy="-1.9" r="0.95" />
    </g>
    {#if marks}
      {#each Array.from({ length: 12 }, (_, k) => k) as k (k)}
        {const at = $derived(polar(R + 12, k * 30))}
        <text class="hour" x={at.x} y={at.y + 2}>{k || 12}</text>
      {/each}
      {#each [15, 30, 45] as m (m)}
        {#if m * 6 < body - 4}
          {const at = $derived(polar(R - 9, tail + m * 6))}
          <text class="mins" x={at.x} y={at.y + 1.5}>{m}</text>
        {/if}
      {/each}
      <text class="ap" x="0" y="2">{ap}</text>
    {/if}
  </svg>
</Reading>

<style>
  .ouroboros { display: block; width: 3.4em; height: auto; overflow: visible; }
  .track { fill: none; stroke: var(--faint); stroke-width: 1; stroke-dasharray: 1 2.2; }
  .body, .head { fill: var(--accent); }
  .scale { fill: none; stroke: var(--paper); stroke-width: 0.45; opacity: 0.75; }
  .band { stroke-width: 1.2; opacity: 0.95; }
  .eye { fill: var(--paper); }
  .tongue { fill: none; stroke: var(--accent); stroke-width: 0.7; stroke-linecap: round; transform-origin: 6.6px 0; animation: flick 3s ease-in-out infinite; }
  .tongue.still { animation: none; }
  @keyframes flick {
    0%, 70%, 100% { transform: scaleX(0); }
    78%, 92% { transform: scaleX(1); }
  }
  @media (prefers-reduced-motion: reduce) {
    .tongue { animation: none; }
  }
  text {
    fill: var(--muted);
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .hour { font-size: 6px; fill: var(--ink); }
  .mins { font-size: 4.4px; }
  .ap { font-size: 5.4px; }
</style>
