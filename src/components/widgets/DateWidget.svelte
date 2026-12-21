<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { bigDate, dayOfYear, formatDate, isoWeek, parts, zoneTz } from '../../lib/time';
  import type { DateProps, Zone } from '../../lib/schema';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: DateProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const tz = $derived(zoneTz(zone));
  const now = $derived(new Date(ticker.now));
  const t = $derived(parts(now, tz));
  const text = $derived(formatDate(now, tz, p.format));
  const big = $derived(bigDate(now, tz));
  const extras = $derived(
    [p.week && `Week ${isoWeek(t.y, t.mo, t.d)}`, p.dayOfYear && `Day ${dayOfYear(t.y, t.mo, t.d)}`]
      .filter(Boolean)
      .join(' · '),
  );
</script>

<div class={['date', { edge, big: p.big }]}>
  {#if p.big}
    <div class="bigrow">
      <span class="num">{big.day}</span>
      <span class="stack"><span class="wd">{big.weekday}</span><span>{big.month}</span></span>
    </div>
  {:else}
    <div class="text">{text}</div>
  {/if}
  {#if extras}<div class="extras">{extras}</div>{/if}
</div>

<style>
  .date {
    display: flex;
    flex-direction: column;
    align-items: inherit;
    line-height: 1.2;
    white-space: nowrap;
    /* In the center, the date sits beside a clock whose digits are 1em tall. */
    font-size: 0.3em;
  }
  .date.edge { font-size: 1em; }
  .date.big:not(.edge) { font-size: 0.5em; }
  .text { letter-spacing: 0.01em; opacity: 0.9; }
  .bigrow {
    display: flex;
    align-items: center;
    gap: 0.35em;
  }
  .num {
    font-size: 2.6em;
    font-weight: 300;
    line-height: 1;
    font-variant-numeric: lining-nums tabular-nums;
    letter-spacing: -0.02em;
  }
  .stack {
    display: flex;
    flex-direction: column;
    text-align: left;
    line-height: 1.15;
    color: var(--muted);
  }
  .wd { color: var(--ink); opacity: 0.9; }
  .extras {
    font-size: 0.8em;
    color: var(--muted);
    margin-top: 0.3em;
    font-variant-numeric: tabular-nums;
  }
</style>
