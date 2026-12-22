<!--
  Numerals: the time in number systems older than ours. Roman letters, with
  N (nulla) for zero as medieval tables wrote it. Babylonian base 60, the
  reason an hour has 60 minutes: every hour, minute and second is one digit of
  corner wedges for tens and upright wedges for ones. Maya base 20, dots for
  ones and bars for fives, the higher place on top and a shell for zero. The
  marks name each number and give a key to the signs.
-->
<script lang="ts">
  import { WEDGE_ROWS, cuneiform, maya, roman } from '../../../lib/tell-math';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, seconds, h12 } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const system = $derived(String(p.system ?? 'roman'));

  const values = $derived([h12 ? t.h % 12 || 12 : t.h, t.mi, ...(seconds ? [t.s] : [])]);
  const NAMES = ['h', 'min', 's'];
  const ap = $derived(h12 ? digital(t, { h12, pad: false }).ap : '');

  // Roman: room for the longest numeral each place can show, so the type keeps its size.
  const romans = $derived(values.map(roman));
  const ROOM = $derived([h12 ? 4 : 5, 7, 7]);

  // Babylonian: one digit a number, each in a slot wide enough for 50 and 9.
  const SLOT = 27, GAP = 6, WH = 12;
  const TEN_ROWS = [[], [1], [2], [3], [2, 2], [3, 2]];
  const width = (n: number, slot: number, gap: number) => n * slot + (n - 1) * gap;

  /** An upright wedge (one): a triangular head and a tapering stroke. */
  const wedge = (cx: number, top: number, h: number) => {
    const hh = Math.min(2.8, h * 0.42);
    return `M${cx - 1.35} ${top}L${cx + 1.35} ${top}L${cx + 0.32} ${top + hh}L${cx + 0.16} ${top + h}L${cx - 0.16} ${top + h}L${cx - 0.32} ${top + hh}Z`;
  };
  /** Two slanting wedges, the later scribes' sign for an empty place. */
  const empty = (cx: number, cy: number, s: number) =>
    [-1, 1]
      .map((k) => {
        const pts: [number, number][] = [[-0.9, -1], [0.9, -1], [0.2, -0.2], [0.1, 1], [-0.1, 1], [-0.2, -0.2]];
        const a = (-50 * Math.PI) / 180;
        return 'M' + pts.map(([x, y]) => `${(cx + k * s * 0.55 + (x * Math.cos(a) - y * Math.sin(a)) * s).toFixed(2)} ${(cy + (x * Math.sin(a) + y * Math.cos(a)) * s).toFixed(2)}`).join('L') + 'Z';
      })
      .join('');
  /** A corner wedge (ten), pointing left. */
  const corner = (x: number, cy: number, s: number) =>
    `M${x + s} ${cy - s * 0.56}L${x} ${cy}L${x + s} ${cy + s * 0.56}L${x + s * 0.6} ${cy}Z`;

  /** The wedges of one Babylonian digit, centered on `cx`. */
  function babylonian(n: number, cx: number): string {
    const { tens, ones } = cuneiform(n);
    if (!n) return empty(cx, WH / 2, 3.2);
    const tr = TEN_ROWS[tens], or = WEDGE_ROWS[ones];
    const s = tr.length > 1 ? 3.8 : 4.8, step = s * 0.7;
    const tw = tens ? Math.max(...tr) * step + s * 0.3 : 0;
    const ow = ones ? Math.max(...or) * 3.3 - 0.6 : 0;
    const gap = tens && ones ? 1.6 : 0;
    let x = cx - (tw + gap + ow) / 2;
    let d = '';
    tr.forEach((cols, r) => {
      const cy = tr.length > 1 ? WH / 2 + (r - 0.5) * (s * 1.25) : WH / 2;
      for (let c = 0; c < cols; c++) d += corner(x + c * step, cy, s);
    });
    x += tw + gap + 1.35;
    const rh = (WH - (or.length - 1) * 0.9) / or.length;
    or.forEach((cols, r) => {
      for (let c = 0; c < cols; c++) d += wedge(x + c * 3.3, r * (rh + 0.9), rh);
    });
    return d;
  }

  // Maya: a cell for each place, the units at the bottom and the twenties above.
  const CW = 20, CG = 10, PH = 15, PG = 5;
  const LEFT = $derived(marks ? 12 : 0);
  const mayas = $derived(values.map(maya));
</script>

<Reading {...props}>
  {#if system === 'babylonian'}
    {const W = $derived(width(values.length, SLOT, GAP))}
    <svg class="numerals babylonian" viewBox="0 0 {W} {marks ? 27 : WH}">
      {#each values as v, i (i)}
        <path class="sign" d={babylonian(v, i * (SLOT + GAP) + SLOT / 2)} />
        {#if marks}<text x={i * (SLOT + GAP) + SLOT / 2} y={WH + 5.2}>{NAMES[i]}</text>{/if}
      {/each}
      {#if marks}
        {const k = $derived(W / 2 - 25)}
        <path class="sign keysign" d={corner(k, 23, 3.2)} />
        <text class="note" x={k + 4.6} y="24.4">10</text>
        <path class="sign keysign" d={wedge(k + 16, 20.6, 4.8)} />
        <text class="note" x={k + 18.4} y="24.4">1</text>
        <path class="sign keysign" d={empty(k + 31, 23, 2)} />
        <text class="note" x={k + 34.4} y="24.4">0</text>
        {#if ap}<text class="note ap" x={W} y="24.4">{ap}</text>{/if}
      {/if}
    </svg>
  {:else if system === 'maya'}
    {const W = $derived(LEFT + width(values.length, CW, CG))}
    {const H = $derived(PH * 2 + PG)}
    <svg class="numerals maya" viewBox="0 0 {W} {marks ? H + 15 : H}">
      {#if marks}
        <line class="rule" x1={LEFT} x2={W} y1={PH + PG / 2} y2={PH + PG / 2} />
        <text class="note level" x="0" y={PH - 0.6}>×20</text>
        <text class="note level" x="0" y={PH + PG + PH - 0.6}>×1</text>
      {/if}
      {#each mayas as places, i (i)}
        {const x0 = $derived(LEFT + i * (CW + CG))}
        {#each places as d, k (k)}
          {const top = $derived((places.length === 1 ? 1 : k) * (PH + PG))}
          {#if !d.bars && !d.dots}
            <g class="shell" transform="translate({x0 + CW / 2} {top + PH - 5})">
              <ellipse rx="7.4" ry="3.6" />
              <path d="M-5 -0.6Q0 -3.2 5 -0.6M-4.2 1.4Q0 -0.6 4.2 1.4" />
            </g>
          {:else}
            {#each Array.from({ length: d.bars }) as _, b (b)}
              <rect class="sign" x={x0 + 1.5} y={top + PH - 2.7 - b * 3.8} width={CW - 3} height="2.7" rx="1" />
            {/each}
            {#each Array.from({ length: d.dots }) as _, c (c)}
              <circle class="sign" cx={x0 + CW / 2 + (c - (d.dots - 1) / 2) * 4.4} cy={top + PH - 1.9 - d.bars * 3.8 - (d.bars ? 0.6 : 0)} r="1.75" />
            {/each}
          {/if}
        {/each}
        {#if marks}<text x={x0 + CW / 2} y={H + 5.6}>{NAMES[i]}</text>{/if}
      {/each}
      {#if marks}
        {const k = $derived(LEFT)}
        <circle class="sign" cx={k + 1.6} cy={H + 11.4} r="1.3" />
        <text class="note" x={k + 4.2} y={H + 12.8}>1</text>
        <rect class="sign" x={k + 10} y={H + 10.4} width="8" height="2" rx="0.8" />
        <text class="note" x={k + 19.6} y={H + 12.8}>5</text>
        <g class="shell" transform="translate({k + 30} {H + 11.4}) scale(0.42)">
          <ellipse rx="7.4" ry="3.6" />
          <path d="M-5 -0.6Q0 -3.2 5 -0.6M-4.2 1.4Q0 -0.6 4.2 1.4" />
        </g>
        <text class="note" x={k + 34.4} y={H + 12.8}>0</text>
        {#if ap}<text class="note ap" x={W} y={H + 12.8}>{ap}</text>{/if}
      {/if}
    </svg>
  {:else}
    <div class="numerals roman">
      {#each romans as r, i (i)}
        {#if i}<span class="sep">:</span>{/if}
        <span class="r" style:min-width="{ROOM[i] * 0.58}em">{r}</span>
      {/each}
      {#if ap}<span class="ap">{ap}</span>{/if}
    </div>
    {#if marks}
      <div class="key">I 1 · V 5 · X 10 · L 50{romans.includes('N') ? ' · N 0' : ''}</div>
    {/if}
  {/if}
</Reading>

<style>
  .numerals { display: block; overflow: visible; }
  .babylonian { width: 4.6em; height: auto; }
  .maya { width: 3.4em; height: auto; }
  .sign { fill: var(--ink); }
  .keysign { fill: var(--muted); }
  .shell ellipse { fill: none; stroke: var(--ink); stroke-width: 1.1; }
  .shell path { fill: none; stroke: var(--ink); stroke-width: 0.8; stroke-linecap: round; }
  .rule { stroke: var(--faint); stroke-width: 0.4; stroke-dasharray: 1 1.4; }
  text {
    fill: var(--muted);
    font-size: 3.6px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .note { text-anchor: start; font-size: 3.4px; }
  .level { font-size: 3.2px; }
  .ap { text-anchor: end; }
  .roman {
    display: flex;
    align-items: baseline;
    font-size: 0.56em;
    line-height: 1.1;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }
  .r { text-align: center; }
  .sep { color: var(--muted); padding: 0 0.08em; }
  .roman .ap { font-size: 0.4em; color: var(--muted); margin-left: 0.3em; }
  /* On a tall screen Roman hours, minutes and seconds go one above the other. */
  @container (aspect-ratio < 0.8) {
    .roman { flex-direction: column; align-items: center; line-height: 1.05; }
    .roman .sep { display: none; }
    .roman .ap { margin: 0.2em 0 0; }
  }
  .key {
    margin-top: 0.3em;
    font-size: 0.2em;
    color: var(--muted);
    white-space: nowrap;
    text-align: center;
  }
</style>
