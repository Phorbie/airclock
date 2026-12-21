<!-- Day, week, month and year progress as concentric rings or labelled bars. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { parts, zoneTz } from '../../lib/time';
  import { spanFraction, type Span } from '../../lib/progress';
  import type { ProgressProps, Zone } from '../../lib/schema';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: ProgressProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const NAMES: Record<Span, string> = { day: 'Day', week: 'Week', month: 'Month', year: 'Year' };
  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const t = $derived(parts(new Date(ticker.now), zoneTz(zone)));
  const spans = $derived((['day', 'week', 'month', 'year'] as Span[]).filter((s) => p[s]));
  const rows = $derived(
    spans.map((s, i) => {
      const f = spanFraction(t, s, p.weekStart);
      return { s, name: NAMES[s], f, pct: Math.floor(f * 100), shade: 100 - i * 17 };
    }),
  );
  const R = 46, STEP = 10.5, W = 7.2;
  const legend = $derived(p.labels || p.percent);
</script>

<div class={['progress', p.style, { edge }]} role="img" aria-label={rows.map((r) => `${r.name} ${r.pct}%`).join(', ')}>
  {#if p.style === 'rings'}
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      {#each rows as r, i (r.s)}
        <circle class="track" r={R - i * STEP} stroke-width={W} />
        <circle
          class="arc"
          r={R - i * STEP}
          stroke-width={W}
          pathLength="100"
          stroke-dasharray="{Math.max(0.01, r.f * 100)} 100"
          style:--shade="{r.shade}%"
        />
      {/each}
    </svg>
    {#if legend}
      <div class="legend" aria-hidden="true">
        {#each rows as r (r.s)}
          <div class="item" style:--shade="{r.shade}%">
            <span class="swatch"></span>
            {#if p.labels}<span class="name">{r.name}</span>{/if}
            {#if p.percent}<span class="pct">{r.pct}%</span>{/if}
          </div>
        {/each}
      </div>
    {/if}
  {:else}
    <div class={['bars', { unnamed: !p.labels, bare: !p.percent }]} aria-hidden="true">
      {#each rows as r (r.s)}
        <div class="row" style:--shade="{r.shade}%">
          {#if p.labels}<span class="name">{r.name}</span>{/if}
          <span class="bar"><span class="fill" style:width="{r.f * 100}%"></span></span>
          {#if p.percent}<span class="pct">{r.pct}%</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .progress {
    --ring: var(--accent-c, var(--ink));
    --tone: color-mix(in srgb, var(--ring) var(--shade, 100%), var(--paper));
    display: flex;
    align-items: center;
    gap: 0.14em;
    line-height: 1.1;
  }
  .progress.edge { font-size: 3.2em; }
  .edge .legend { font-size: 0.17em; }
  .edge .row .name, .edge .row .pct { font-size: 0.17em; }
  svg { width: 1em; height: 1em; overflow: visible; rotate: -90deg; flex: none; }
  .track { fill: none; stroke: color-mix(in srgb, var(--ink) 10%, transparent); }
  .arc { fill: none; stroke: color-mix(in srgb, var(--ring) var(--shade), var(--paper)); stroke-linecap: round; }
  .legend { display: flex; flex-direction: column; gap: 0.35em; font-size: 0.12em; white-space: nowrap; }
  .item { display: flex; align-items: center; gap: 0.5em; }
  .swatch { width: 0.7em; height: 0.7em; border-radius: 50%; background: var(--tone); flex: none; }
  .name { color: var(--muted); }
  .pct { font-variant-numeric: tabular-nums; color: var(--ink); }
  .legend .pct { margin-left: auto; padding-left: 0.6em; }
  .bars { display: grid; gap: 0.08em; font-size: 1em; }
  .row {
    display: grid;
    grid-template-columns: auto 3em auto;
    align-items: center;
    gap: 0.1em;
  }
  .row .name, .row .pct { font-size: 0.12em; white-space: nowrap; }
  .row .name { min-width: 3.4em; }
  .row .pct { min-width: 2.6em; text-align: right; }
  .bar {
    height: 0.07em;
    border-radius: 0.04em;
    background: color-mix(in srgb, var(--ink) 10%, transparent);
    overflow: hidden;
  }
  .fill { display: block; height: 100%; border-radius: inherit; background: var(--tone); }
  .unnamed .row { grid-template-columns: 3em auto; }
  .bare .row { grid-template-columns: auto 3em; }
</style>
