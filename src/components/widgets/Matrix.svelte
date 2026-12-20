<!-- A dot-matrix display: every dot drawn, the lit ones bright. -->
<script lang="ts">
  import { digital } from '../../lib/time';
  import { dotLine } from '../../lib/glyphs';
  import type { FaceProps } from './faces';

  let { t, p, seconds, h12, lowPower }: FaceProps = $props();

  const PITCH = 10, R = 3.9, SMALL = 0.45;
  const d = $derived(digital(t, { h12, pad: p.pad }));
  const ap = $derived(h12 && p.meridiem ? d.ap : '');
  const dim = $derived(p.blink && !lowPower && t.s % 2 === 1);
  const main = $derived(dotLine(d.hh.padStart(2, ' ') + ':' + d.mm));
  // The colon is the fifth glyph column block: two digits (5 + 1 + 5 + 1) in.
  const colonX = 12;
  const tail = $derived(seconds ? dotLine(d.ss) : null);
  const apLine = $derived(ap ? dotLine(ap.slice(0, 2)) : null);
  const tailX = $derived(main.cols * PITCH + PITCH);
  const w = $derived(
    tailX + Math.max(tail?.cols ?? 0, apLine?.cols ?? 0) * PITCH * SMALL + (tail || apLine ? 0 : -PITCH),
  );
</script>

<svg class="matrix" viewBox="0 0 {w} {7 * PITCH}" style:width="{w / (7 * PITCH)}em" role="timer" aria-label="{d.hh}:{d.mm}{ap ? ' ' + ap : ''}">
  {#each main.dots as dt, i (i)}
    <circle cx={dt.x * PITCH + PITCH / 2} cy={dt.y * PITCH + PITCH / 2} r={R} class={{ on: dt.on, colon: dt.x === colonX, dim }} />
  {/each}
  {#if apLine}
    <g transform="translate({tailX} 0) scale({SMALL})" class="ap">
      {#each apLine.dots as dt, i (i)}
        <circle cx={dt.x * PITCH + PITCH / 2} cy={dt.y * PITCH + PITCH / 2} r={R} class={{ on: dt.on }} />
      {/each}
    </g>
  {/if}
  {#if tail}
    <g transform="translate({tailX} {7 * PITCH * (1 - SMALL)}) scale({SMALL})" class="ss">
      {#each tail.dots as dt, i (i)}
        <circle cx={dt.x * PITCH + PITCH / 2} cy={dt.y * PITCH + PITCH / 2} r={R} class={{ on: dt.on }} />
      {/each}
    </g>
  {/if}
</svg>

<style>
  .matrix { display: block; height: 1em; overflow: visible; }
  circle { fill: color-mix(in srgb, var(--ink) 8%, transparent); }
  circle.on { fill: var(--ink); }
  circle.on.colon.dim { fill: color-mix(in srgb, var(--ink) 15%, transparent); }
  .ap circle.on { fill: var(--muted); }
  .ss circle.on { fill: var(--accent); }
</style>
