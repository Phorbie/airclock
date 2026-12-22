<!--
  Linear: a track for the hours, one for the minutes and one for the seconds,
  each filling as its hand would go round. Straight or bent into rings, drawn
  as lines, bars or gradients; or as liquid rising in three tubes.
-->
<script lang="ts">
  import { useTicker } from '../../lib/ticker.svelte';
  import { tracks as tracksOf, type Track } from '../../lib/tell';
  import { reducedMotion } from '../../lib/motion';
  import type { FaceProps } from './faces';
  import Reading from './tell/Reading.svelte';
  const ticker = useTicker();

  let props: FaceProps = $props();
  const { t, p, seconds, h12, lowPower } = $derived(props);

  // Sweep and railway glide on animation frames; railway waits at the end of each minute.
  const sweep = $derived(p.motion !== 'tick' && !reducedMotion() && !lowPower);
  $effect(() => {
    if (seconds && sweep) return ticker.sweep();
  });

  const marks = $derived(p.reading !== 'art');
  const paint = $derived(String(p.paint ?? 'line'));
  const liquid = $derived(paint === 'liquid');
  const rings = $derived(!liquid && p.shape === 'rings');
  const wide = $derived(!liquid && !rings && !!p.wide);

  const sec = $derived.by(() => {
    if (!(seconds && sweep)) return t.s;
    const ms = ticker.frame % 60000;
    return (p.motion === 'railway' ? Math.min(1, ms / 58500) : ms / 60000) * 60;
  });
  const tracks = $derived(tracksOf(t, h12, seconds, sec));

  /** Numbers along a track's scale: quarters of it. */
  const labels = (tr: Track) =>
    tr.name === 'hour' ? (tr.of === 12 ? ['12', '3', '6', '9', '12'] : ['0', '6', '12', '18', '24']) : ['0', '15', '30', '45', '60'];

  // Each instance's gradients need ids of their own.
  const uid = 'ln' + Math.random().toString(36).slice(2, 8);

  // --- Straight -----------------------------------------------------------
  const M = 4;
  const W = $derived(wide ? 200 : 100);
  const thick = $derived(paint === 'line' ? 1.4 : 4.2);
  const step = $derived((marks ? 15 : 10) + (paint === 'line' ? 0 : 2));
  const H = $derived(14 + (tracks.length - 1) * step + (marks ? 5 : 0));
  const x = (f: number) => M + (W - 2 * M) * f;
  const y = (i: number) => 7 + i * step;

  // --- Rings: hours outside, seconds inside ---------------------------------
  const R0 = 44;
  const ringStep = $derived(paint === 'line' ? 8 : 10);
  const ringW = $derived(paint === 'line' ? 2 : 6.5);
  function arc(r: number, f: number): string {
    const a = Math.min(f, 0.99999) * 2 * Math.PI;
    const ex = 50 + r * Math.sin(a), ey = 50 - r * Math.cos(a);
    return `M50 ${50 - r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${ex.toFixed(3)} ${ey.toFixed(3)}`;
  }
  const at = (r: number, f: number) => [50 + r * Math.sin(f * 2 * Math.PI), 50 - r * Math.cos(f * 2 * Math.PI)];
  /**
   * A ring's gradient: faint arcs laid over each other, each starting a step
   * further round and all ending at the hand, so the ring darkens toward it
   * with no seams to show (SVG has no gradient that follows a circle).
   */
  const LAYERS = 24;
  const starts = (f: number) => Array.from({ length: LAYERS }, (_, k) => k / LAYERS).filter((a) => a < f);
  function arcFrom(r: number, from: number, to: number): string {
    const [sx, sy] = at(r, from), [ex, ey] = at(r, Math.min(to, 0.99999));
    return `M${sx.toFixed(3)} ${sy.toFixed(3)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${ex.toFixed(3)} ${ey.toFixed(3)}`;
  }
  // Ticks round the outer ring, and the hour track's numbers outside them.
  const ringTicks = $derived(
    Array.from({ length: 12 }, (_, k) => ({ major: k % 3 === 0, a: at(R0 + ringW / 2 + 1.2, k / 12), b: at(R0 + ringW / 2 + (k % 3 ? 2.4 : 3.4), k / 12) })),
  );
  const ringLabels = $derived(labels(tracks[0]).slice(0, 4).map((l, k) => ({ l, at: at(R0 + ringW / 2 + 7.5, k / 4) })));

  // --- Liquid: tubes ------------------------------------------------------
  const TW = 16, TH = 80;
  const TG = $derived(marks ? 17 : 10);
  const LW = $derived(tracks.length * TW + (tracks.length - 1) * TG + (marks ? 14 : 4));
  const tubeX = (i: number) => 2 + i * (TW + TG);
  /** Numbers up a tube's side: quarters of its scale, without the 0. */
  const sideLabels = (tr: Track) => labels(tr).slice(1);
</script>

<Reading {...props}>
  {#if liquid}
    <svg class="linear liquid" viewBox="0 0 {LW} {TH + (marks ? 12 : 4)}" style:width="{(LW / (TH + (marks ? 12 : 4))) * 3}em">
      <defs>
        <path id="{uid}-wave" d="M0 0 q{TW / 4} -2.2 {TW / 2} 0 t{TW / 2} 0 t{TW / 2} 0 t{TW / 2} 0 t{TW / 2} 0 V{TH} H0 Z" />
      </defs>
      {#each tracks as tr, i (tr.name)}
        <g class="tube {tr.name}" transform="translate({tubeX(i)} 2)">
          <clipPath id="{uid}-c{i}"><rect width={TW} height={TH} rx={TW / 2} /></clipPath>
          <rect class="glass" width={TW} height={TH} rx={TW / 2} />
          <g clip-path="url(#{uid}-c{i})">
            <g class="level" style:transform="translateY({TH * (1 - tr.f)}px)">
              <use class={['wave', { still: lowPower }]} href="#{uid}-wave" />
            </g>
          </g>
          {#if marks}
            {#each Array.from({ length: 13 }, (_, k) => k) as k}
              <line class={['tick', { major: k % 3 === 0 }]} x1={TW - (k % 3 === 0 ? 5 : 3)} x2={TW} y1={TH * (1 - k / 12)} y2={TH * (1 - k / 12)} />
            {/each}
            {#each sideLabels(tr) as l, k}<text class="side" x={TW + 1.5} y={TH * (1 - (k + 1) / 4) + 1.6}>{l}</text>{/each}
            <text x={TW / 2} y={TH + 8}>{tr.name === 'hour' ? 'h' : tr.name === 'minute' ? 'min' : 's'}</text>
          {/if}
        </g>
      {/each}
    </svg>
  {:else if rings}
    <svg class="linear rings" viewBox="-8 -8 116 116">
      {#each tracks as tr, i (tr.name)}
        {const r = $derived(R0 - i * ringStep)}
        <g class="ring {tr.name} {paint}" style:--rw={ringW}>
          <circle class="bg" cx="50" cy="50" {r} />
          {#if paint === 'gradient'}
            {#each starts(tr.f) as a (a)}<path class="seg" d={arcFrom(r, a, tr.f)} />{/each}
          {:else if tr.f > 0.0005}
            <path class="fill" d={arc(r, tr.f)} />
          {/if}
          {#if paint === 'line' && p.marker !== 'none'}
            <circle class="mark" cx={at(r, tr.f)[0]} cy={at(r, tr.f)[1]} r={1.9 * Number(p.markerSize)} />
          {/if}
        </g>
      {/each}
      {#if marks}
        {#each ringTicks as tk, k (k)}
          <line class={['tick', { major: tk.major }]} x1={tk.a[0]} y1={tk.a[1]} x2={tk.b[0]} y2={tk.b[1]} />
        {/each}
        {#each ringLabels as rl (rl.l + rl.at[0])}
          <text x={rl.at[0]} y={rl.at[1] + 2.4}>{rl.l}</text>
        {/each}
      {/if}
    </svg>
  {:else}
    <svg class={['linear', { wide }]} viewBox="0 0 {W} {H}">
      {#if paint === 'gradient'}
        <defs>
          <linearGradient id="{uid}-g" gradientUnits="userSpaceOnUse" x1={M} x2={W - M}><stop offset="0" /><stop offset="1" /></linearGradient>
          <linearGradient id="{uid}-gs" gradientUnits="userSpaceOnUse" x1={M} x2={W - M}><stop offset="0" /><stop offset="1" /></linearGradient>
        </defs>
      {/if}
      {#each tracks as tr, i (tr.name)}
        <g class="track {tr.name} {paint}" style:--th={thick}>
          <line class="bg" x1={M} y1={y(i)} x2={W - M} y2={y(i)} />
          {#if tr.f > 0.0005 || paint === 'line'}
            <line
              class="fill"
              x1={M}
              y1={y(i)}
              x2={x(tr.f)}
              y2={y(i)}
              style:stroke={paint === 'gradient' ? `url(#${uid}-${tr.name === 'second' ? 'gs' : 'g'})` : null}
            />
          {/if}
          {#if marks}
            {#each Array.from({ length: 13 }, (_, k) => k) as k}
              <line
                class={['tick', { major: k % 3 === 0 }]}
                x1={x(k / 12)}
                x2={x(k / 12)}
                y1={y(i) + thick / 2 + 0.6}
                y2={y(i) + thick / 2 + (k % 3 === 0 ? 2.6 : 1.6)}
              />
            {/each}
            {#each labels(tr) as l, k}
              <text x={x(k / 4)} y={y(i) + thick / 2 + 6.4}>{l}</text>
            {/each}
          {/if}
          {#if paint === 'line' && p.marker !== 'none'}
            <g transform="translate({x(tr.f)} {y(i)}) scale({p.markerSize})">
              {#if p.marker === 'circle'}
                <circle class="mark" r="1.7" />
              {:else if p.marker === 'line'}
                <rect class="mark" x="-0.45" y="-2.8" width="0.9" height="5.6" rx="0.3" />
              {:else if p.marker === 'triangle'}
                <polygon class="mark" points="0,-1.6 -1.8,-4.6 1.8,-4.6" />
              {:else}
                <polygon class="mark" points="0,-2.3 2,0 0,2.3 -2,0" />
              {/if}
            </g>
          {/if}
        </g>
      {/each}
    </svg>
  {/if}
</Reading>

<style>
  .linear { display: block; width: 6.4em; height: auto; overflow: visible; }
  .linear.wide { width: 12.8em; }
  .linear.rings { width: 3.2em; }

  .bg { stroke: var(--faint); stroke-width: 0.8; stroke-linecap: round; fill: none; }
  .fill { stroke: var(--ink); stroke-width: var(--th, 1.4); stroke-linecap: round; fill: none; }
  .track:not(.line) .bg { stroke-width: var(--th); }
  .second .fill { stroke: var(--accent); }
  .second .mark { fill: var(--accent); }
  .mark { fill: var(--ink); }
  stop { stop-color: var(--faint); }
  stop + stop { stop-color: var(--ink); }
  [id$='-gs'] stop + stop { stop-color: var(--accent); }

  .ring .bg { stroke-width: var(--rw); }
  .ring .fill, .ring .seg { stroke-width: var(--rw); }
  .ring .seg { stroke: var(--ink); stroke-opacity: 0.14; stroke-linecap: butt; fill: none; }
  .ring.second .seg { stroke: var(--accent); }

  .tick { stroke: var(--muted); stroke-width: 0.45; }
  .tick.major { stroke-width: 0.75; }
  text {
    fill: var(--muted);
    font-size: 3.6px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .rings text { font-size: 7px; }
  .liquid text { font-size: 5.5px; }
  .liquid text.side { text-anchor: start; font-size: 4.4px; }
  .liquid .tick { stroke-width: 0.6; }

  .glass { fill: var(--faint); opacity: 0.55; }
  .wave { fill: var(--ink); opacity: 0.92; animation: slosh 2.6s linear infinite; }
  .tube.second .wave { fill: var(--accent); }
  .wave.still { animation: none; }
  .level { transition: transform 900ms cubic-bezier(0.3, 0.7, 0.3, 1); }
  @keyframes slosh {
    from { transform: translateX(-16px); }
    to { transform: translateX(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .wave { animation: none; }
  }
</style>
