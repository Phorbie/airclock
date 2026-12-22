<!--
  A ring of 60 minute ticks round a face, longer every five: the minutes gone
  in ink, the rest faint, this minute in the accent color. With labels, 0, 15,
  30 and 45 outside it. Drawn as three paths, not 60 lines.
-->
<script lang="ts">
  import { polar } from '../../../lib/tell-shape';

  let { r, minute, labels = false, size = 5 }: { r: number; minute: number; labels?: boolean; size?: number } = $props();

  const tick = (m: number) => {
    const a = polar(r, m * 6), b = polar(r + (m % 5 === 0 ? size : size * 0.55), m * 6);
    return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  };
  const ALL = Array.from({ length: 60 }, (_, m) => m);
  const gone = $derived(ALL.filter((m) => m < minute).map(tick).join(''));
  const left = $derived(ALL.filter((m) => m > minute).map(tick).join(''));
</script>

<path class="left" d={left} />
<path class="gone" d={gone} />
<path class="now" d={tick(minute)} />
{#if labels}
  {#each [0, 15, 30, 45] as m (m)}
    {const at = $derived(polar(r + size + 5.2, m * 6))}
    <text class="tick-label" x={at.x} y={at.y + 1.7}>{m}</text>
  {/each}
{/if}

<style>
  path { fill: none; stroke-width: 1.1; stroke-linecap: round; }
  .left { stroke: var(--faint); }
  .gone { stroke: var(--muted); }
  .now { stroke: var(--accent); stroke-width: 1.8; }
  .tick-label {
    fill: var(--muted);
    font-size: 4.6px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
</style>
