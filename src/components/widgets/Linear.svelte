<script lang="ts">
  import { useTicker } from '../../lib/ticker.svelte';
  import type { FaceProps } from './faces';
  import { reducedMotion } from '../../lib/motion';
  const ticker = useTicker();

  let { t, p, seconds }: FaceProps = $props();
  // Sweep and railway glide on animation frames; railway waits at the end of each minute.
  const sweep = $derived(p.motion !== 'tick' && !reducedMotion());
  // Reading help: tick marks and numbers from the Marks level up.
  const ticks = $derived(p.reading !== 'art');
  const numerals = $derived(p.reading !== 'art');
  const marker = $derived(p.marker);
  const markerSize = $derived(p.markerSize);
  const wide = $derived(p.wide);

  $effect(() => {
    if (seconds && sweep) return ticker.sweep();
  });

  const M = 4;
  const W = $derived(wide ? 200 : 100);
  const step = $derived(numerals ? 15 : 10);
  const tracks = $derived.by(() => {
    const ms = seconds && sweep ? ticker.frame % 60000 : t.s * 1000;
    const secFrac = p.motion === 'railway' && sweep ? Math.min(1, ms / 58500) : ms / 60000;
    const list = [
      { name: 'hour', f: ((t.h % 12) + t.mi / 60) / 12, labels: ['12', '3', '6', '9', '12'] },
      { name: 'minute', f: (t.mi + t.s / 60) / 60, labels: ['0', '15', '30', '45', '60'] },
    ];
    if (seconds) list.push({ name: 'second', f: secFrac, labels: ['0', '15', '30', '45', '60'] });
    return list.map((tr, i) => ({ ...tr, y: 7 + i * step }));
  });
  const H = $derived(14 + (tracks.length - 1) * step + (numerals ? 5 : 0));
  const x = (f: number) => M + (W - 2 * M) * f;
</script>

<svg class={['linear', { wide }]} viewBox="0 0 {W} {H}" role="img" aria-label="Linear clock">
  {#each tracks as tr (tr.name)}
    <g class="track {tr.name}">
      <line class="bg" x1={M} y1={tr.y} x2={W - M} y2={tr.y} />
      <line class="fill" x1={M} y1={tr.y} x2={x(tr.f)} y2={tr.y} />
      {#if ticks}
        {#each Array.from({ length: 13 }, (_, i) => i) as i}
          <line
            class={['tick', { major: i % 3 === 0 }]}
            x1={x(i / 12)}
            x2={x(i / 12)}
            y1={tr.y - (i % 3 === 0 ? 2.2 : 1.3)}
            y2={tr.y + (i % 3 === 0 ? 2.2 : 1.3)}
          />
        {/each}
      {/if}
      {#if numerals}
        {#each tr.labels as l, i}
          <text x={x(i / 4)} y={tr.y + 6.6}>{l}</text>
        {/each}
      {/if}
      {#if marker !== 'none'}
        <g transform="translate({x(tr.f)} {tr.y}) scale({markerSize})">
          {#if marker === 'circle'}
            <circle class="mark" r="1.7" />
          {:else if marker === 'line'}
            <rect class="mark" x="-0.45" y="-2.8" width="0.9" height="5.6" rx="0.3" />
          {:else if marker === 'triangle'}
            <polygon class="mark" points="0,1.6 -1.8,4.6 1.8,4.6" />
          {:else}
            <polygon class="mark" points="0,-2.3 2,0 0,2.3 -2,0" />
          {/if}
        </g>
      {/if}
    </g>
  {/each}
</svg>

<style>
  .linear {
    display: block;
    width: 6.4em;
    height: auto;
    overflow: visible;
  }
  .linear.wide { width: 12.8em; }
  .bg { stroke: var(--faint); stroke-width: 0.8; stroke-linecap: round; }
  .fill { stroke: var(--ink); stroke-width: 1.4; stroke-linecap: round; }
  .second .fill, .second .mark { stroke: var(--accent); fill: var(--accent); }
  .tick { stroke: var(--muted); stroke-width: 0.45; }
  .tick.major { stroke-width: 0.75; }
  .mark { fill: var(--ink); }
  text {
    fill: var(--muted);
    font-size: 3.6px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
</style>
