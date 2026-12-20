<!-- Seven-segment LED digits, with the unlit segments faintly visible. -->
<script lang="ts">
  import { digital } from '../../lib/time';
  import { SEGMENTS, segmentPaths } from '../../lib/glyphs';
  import type { FaceProps } from './faces';

  let { t, p, seconds, h12, lowPower }: FaceProps = $props();

  const PATHS = segmentPaths();
  const ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const CELL = 56, GAP = 14, COLON = 26, H = 100, SKEW = 14, SMALL = 0.46;

  const d = $derived(digital(t, { h12, pad: p.pad }));
  const ap = $derived(h12 && p.meridiem ? d.ap : '');
  const dim = $derived(p.blink && !lowPower && t.s % 2 === 1);
  const layout = $derived.by(() => {
    const digits: { ch: string; x: number; y: number; k: number; tail?: boolean }[] = [];
    let x = SKEW;
    for (const ch of d.hh.padStart(2, ' ')) digits.push({ ch, x, y: 0, k: 1 }), (x += CELL + GAP);
    const colon = x + COLON / 2 - GAP / 2;
    x += COLON;
    for (const ch of d.mm) digits.push({ ch, x, y: 0, k: 1 }), (x += CELL + GAP);
    let w = x - GAP;
    const tailX = w + GAP * 1.4;
    if (seconds) {
      let sx = tailX;
      for (const ch of d.ss) digits.push({ ch, x: sx, y: H * (1 - SMALL), k: SMALL, tail: true }), (sx += (CELL + GAP) * SMALL);
      w = Math.max(w, sx - GAP * SMALL);
    }
    if (ap) w = Math.max(w, tailX + 40);
    return { digits, colon, w: w + 2, tailX };
  });
</script>

<svg
  class="segment"
  viewBox="0 0 {layout.w} {H}"
  style:width="{layout.w / H}em"
  role="timer"
  aria-label="{d.hh}:{d.mm}{ap ? ' ' + ap : ''}"
>
  <g transform="skewX(-8)">
    {#each layout.digits as dg, i (i)}
      <g class={['digit', { tail: dg.tail }]} transform="translate({dg.x} {dg.y}) scale({dg.k})">
        {#each ORDER as s}
          <polygon points={PATHS[s]} class={{ on: SEGMENTS[dg.ch]?.includes(s) }} />
        {/each}
      </g>
    {/each}
    <g class={['colon', { dim }]}>
      <rect x={layout.colon - 5} y="27" width="10" height="10" rx="1.5" />
      <rect x={layout.colon - 5} y="63" width="10" height="10" rx="1.5" />
    </g>
  </g>
  {#if ap}<text x={layout.tailX} y="26">{ap}</text>{/if}
</svg>

<style>
  .segment { display: block; height: 1em; overflow: visible; }
  polygon { fill: color-mix(in srgb, var(--ink) 7%, transparent); }
  polygon.on { fill: var(--ink); }
  .tail polygon.on { fill: var(--accent); }
  .colon rect { fill: var(--ink); transition: opacity 200ms ease; }
  .colon.dim rect { opacity: 0.12; }
  text { fill: var(--muted); font-size: 24px; font-family: var(--font); font-weight: 600; letter-spacing: 0.06em; }
</style>
