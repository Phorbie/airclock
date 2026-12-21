<!--
  The constellation face: each digit is a figure of stars joined by faint
  lines. When a digit changes its stars drift to their new places and the new
  lines draw themselves in. Stars have a size of their own, a soft halo, and a
  slow twinkle (none in low power or with reduced motion).
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { digital } from '../../lib/time';
  import { reducedMotion } from '../../lib/motion';
  import { slowly } from '../../lib/slowly';
  import type { FaceProps } from './faces';

  let { t, p, seconds, h12, lowPower }: FaceProps = $props();

  // Each digit drawn in a 10 × 16 box: star positions, then the lines between them.
  // Points run roughly top to bottom so stars travel short ways when a digit changes.
  const GLYPHS: [number[][], number[][]][] = [
    [[[5, 0.6], [8.6, 3.2], [9.2, 8.4], [7.8, 13.6], [4.6, 15.4], [1.4, 12.6], [0.8, 7.4], [2.2, 2.6]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]]],
    [[[2.4, 3.6], [5.8, 0.6], [5.8, 5.8], [5.6, 10.6], [5.8, 15.4], [2.6, 15.4], [8.8, 15.2]], [[0, 1], [1, 2], [2, 3], [3, 4], [5, 4], [4, 6]]],
    [[[1, 3.4], [4.8, 0.6], [8.6, 2.6], [8.6, 6.6], [5.4, 10], [1, 15.4], [5, 15.4], [9.2, 15.2]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]],
    [[[1, 2], [5, 0.6], [8.8, 2.8], [4.4, 7.6], [8.2, 8.6], [9, 12.2], [5.6, 15.4], [1, 14]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]],
    [[[7.2, 0.8], [3.8, 5.6], [0.8, 10.6], [7, 10.6], [9.4, 10.6], [7, 15.4]], [[0, 1], [1, 2], [2, 3], [3, 4], [0, 3], [3, 5]]],
    [[[9, 0.8], [1.8, 0.8], [1.2, 7], [5.6, 5.8], [9, 9.6], [7, 14.6], [1.4, 14.2]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]],
    [[[8, 1], [3.6, 3.6], [5.4, 6.8], [1, 9.6], [9, 10], [2.8, 14.6], [7.6, 14.6]], [[0, 1], [1, 3], [3, 5], [5, 6], [6, 4], [4, 2], [2, 3]]],
    [[[0.8, 1], [5, 0.8], [9.2, 1], [6.2, 7.6], [3.8, 15.4]], [[0, 1], [1, 2], [2, 3], [3, 4]]],
    [[[5, 0.6], [1.6, 3.6], [8.4, 3.6], [5, 7.4], [1, 11.4], [9, 11.4], [5, 15.4]], [[0, 2], [2, 3], [3, 1], [1, 0], [3, 5], [5, 6], [6, 4], [4, 3]]],
    [[[5, 0.6], [2.2, 1.6], [8.6, 3.2], [1.2, 5.4], [8.2, 7.4], [4.2, 8.6], [8, 12.4], [4.4, 15.4]], [[0, 2], [2, 4], [4, 5], [5, 3], [3, 1], [1, 0], [4, 6], [6, 7]]],
  ];
  const SLOTS = 8;
  // Star sizes by slot, so each figure has a few bright stars and some faint ones.
  const SIZE = [0.62, 0.4, 0.52, 0.34, 0.58, 0.3, 0.46, 0.38];

  const d = $derived(digital(t, { h12, pad: p.pad }));
  const showAp = $derived(h12 && p.meridiem && !!d.ap);
  const still = $derived((getContext<boolean>('ac:preview') ?? false) || lowPower || reducedMotion());

  /** Cells left to right: a digit (with its slot positions) or the colon. */
  interface Cell { kind: 'digit' | 'colon'; x: number; scale: number; y: number; digit: number; key: string }
  const cells = $derived.by(() => {
    const out: Cell[] = [];
    let x = 0;
    const add = (text: string, scale: number, y: number, prefix: string) =>
      [...text].forEach((ch, i) => {
        out.push({ kind: 'digit', x, scale, y, digit: +ch, key: prefix + (text.length - i) });
        x += 12.2 * scale;
      });
    add(d.hh, 1, 0, 'h');
    out.push({ kind: 'colon', x, scale: 1, y: 0, digit: 0, key: 'c' });
    x += 5.2;
    add(d.mm, 1, 0, 'm');
    if (seconds) {
      x += 2;
      add(d.ss, 0.42, 16 - 16 * 0.42, 's');
    }
    return { list: out, width: x };
  });

  /** Where each of a digit's eight stars sits; spare stars wait, unseen, on the last point. */
  function slots(digit: number) {
    const pts = GLYPHS[digit][0];
    return Array.from({ length: SLOTS }, (_, i) => ({ at: pts[Math.min(i, pts.length - 1)], shown: i < pts.length }));
  }
  const width = $derived(cells.width + (showAp ? 7 : 0));
  // Each star twinkles on its own clock.
  // Long cycles of several glints each, stepped a few times a second (slowly) instead of every frame.
  const twinkle = (key: string, i: number) => 14 + ((key.charCodeAt(0) * 7 + i * 13) % 17) / 2;
  let root: HTMLSpanElement;
  $effect(() => {
    if (!still) return slowly(root);
  });
</script>

<span class={['constellation', { still }]} bind:this={root} role="timer" aria-label="{d.hh}:{d.mm}{showAp ? ' ' + d.ap : ''}">
  <svg viewBox="-1 -1.4 {width + 2} 18.8" style:width="{(width + 2) / 16}em" aria-hidden="true">
    {#each cells.list as c (c.key)}
      <g transform="translate({c.x} {c.y}) scale({c.scale})">
        {#if c.kind === 'colon'}
          <circle class="halo" cx="2" cy="5.4" r="1.3" />
          <circle class="star" cx="2" cy="5.4" r="0.5" />
          <circle class="halo" cx="2" cy="11" r="1.3" />
          <circle class="star" cx="2" cy="11" r="0.5" />
        {:else}
          {#key c.digit}
            <g class="lines">
              {#each GLYPHS[c.digit][1] as [a, b]}
                {const pa = $derived(GLYPHS[c.digit][0][a])}
                {const pb = $derived(GLYPHS[c.digit][0][b])}
                <line x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} style:--len={Math.hypot(pb[0] - pa[0], pb[1] - pa[1]).toFixed(2)} />
              {/each}
            </g>
          {/key}
          {#each slots(c.digit) as s, i}
            <g class={['pt', { gone: !s.shown }]} style:transform="translate({s.at[0]}px, {s.at[1]}px)">
              <circle class="halo" r={SIZE[i] * 2.1} style:animation-duration="{twinkle(c.key, i)}s" />
              <circle class="star" r={SIZE[i]} />
            </g>
          {/each}
        {/if}
      </g>
    {/each}
    {#if showAp}
      <text x={cells.width + 0.8} y="3.6">{d.ap}</text>
    {/if}
  </svg>
</span>

<style>
  .constellation {
    display: inline-flex;
    line-height: 1;
  }
  svg {
    display: block;
    height: 1.17em;
    overflow: visible;
  }
  .star { fill: var(--ink); }
  .halo {
    /* Mixed toward the ground: a glow on dark themes, a soft tint on light ones. */
    fill: color-mix(in srgb, color-mix(in srgb, var(--accent) 60%, var(--ink)) 50%, var(--paper));
    opacity: 0.5;
    animation: twinkle 16s ease-in-out infinite alternate;
  }
  .pt {
    transition:
      transform 1.1s cubic-bezier(0.45, 0, 0.2, 1),
      opacity 0.8s ease;
  }
  .pt.gone { opacity: 0; }
  .lines line {
    stroke: color-mix(in srgb, var(--accent) 60%, var(--muted));
    stroke-width: 0.16;
    stroke-linecap: round;
    opacity: 0.55;
    stroke-dasharray: var(--len);
    stroke-dashoffset: var(--len);
    animation: draw 0.9s ease-out 0.75s forwards;
  }
  text {
    fill: var(--muted);
    font-family: var(--ui-font, sans-serif);
    font-size: 2.9px;
    letter-spacing: 0.1em;
    font-weight: 450;
  }
  .still .halo { animation: none; }
  .still .pt { transition: none; }
  .still .lines line { animation: none; stroke-dashoffset: 0; }
  @keyframes twinkle {
    0% { opacity: 0.25; }
    14% { opacity: 0.7; }
    30% { opacity: 0.3; }
    44% { opacity: 0.62; }
    58% { opacity: 0.25; }
    72% { opacity: 0.68; }
    86% { opacity: 0.35; }
    100% { opacity: 0.6; }
  }
  @keyframes draw {
    to { stroke-dashoffset: 0; }
  }
</style>
