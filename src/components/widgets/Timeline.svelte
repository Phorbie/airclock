<!-- The day as a line: your blocks on it, daylight behind them, the past dimmed, and a marker for now. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ticker } from '../../lib/ticker.svelte';
  import { fmt, parts, zoneTz } from '../../lib/time';
  import { CITIES } from '../../lib/cities';
  import { daylightSpans, parseBlocks } from '../../lib/days';
  import type { Place, Zone } from '../../lib/schema';
  import type { TimelineProps } from '../../lib/schema-more';

  let { p, firstZone, edge }: { p: TimelineProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const tz = $derived(zoneTz(zone));
  const now = $derived(new Date(ticker.now));
  const t = $derived(parts(now, tz));
  const from = $derived(p.from * 60);
  const to = $derived(Math.max(p.to * 60, from + 60));
  const pct = (min: number) => ((Math.min(to, Math.max(from, min)) - from) / (to - from)) * 100;
  const minute = $derived(t.h * 60 + t.mi);

  // Daylight where the zone is: its own coordinates, or a city in the same zone.
  const coords = $derived.by(() => {
    const z = zone as Place;
    if (typeof z === 'object' && z.lat !== undefined) return z as Required<Place>;
    const zoneName = tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return CITIES.find((c) => c.tz === zoneName && c.lat !== undefined) as Required<Place> | undefined;
  });
  const dayKey = $derived(`${t.y}-${t.mo}-${t.d}`);
  const light = $derived.by(() => {
    void dayKey; // once a day is enough
    return p.daylight && coords ? daylightSpans(now, tz, coords.lat, coords.lon) : [];
  });
  const blocks = $derived(parseBlocks(p.blocks).filter((b) => b.to > from && b.from < to));
  const step = $derived(to - from > 12 * 60 ? 3 : to - from > 6 * 60 ? 2 : 1);
  // Hour marks in the browser's own 12- or 24-hour habit, without "AM": the shading says which half.
  const h12 = fmt(undefined, { hour: 'numeric' }).resolvedOptions().hour12;
  const ticks = $derived.by(() => {
    const out: { h: number; text: string }[] = [];
    for (let h = Math.ceil(from / 60); h * 60 <= to; h++) {
      if (h % step) continue;
      const hh = h % 24;
      out.push({ h, text: String(h12 ? hh % 12 || 12 : hh) });
    }
    return out;
  });
  const current = $derived(blocks.find((b) => minute >= b.from && minute < b.to));
  const next = $derived(current ? undefined : blocks.find((b) => b.from > minute));
  const clockTime = (min: number) =>
    fmt(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, 0, min)));
</script>

<div class={['timeline', { edge }]} role="img" aria-label="Day timeline{current ? `, now: ${current.label}` : ''}">
  {#if current || next}
    <div class="head">
      {#if current}
        <b>{current.label}</b> · until {clockTime(current.to)}
      {:else if next}
        Next · <b>{next.label}</b> at {clockTime(next.from)}
      {/if}
    </div>
  {/if}
  <div class="bar">
    <div class="track">
      {#each light as [a, b] (a)}
        <span class="light" style:left="{pct(a)}%" style:width="{pct(b) - pct(a)}%"></span>
      {/each}
      {#each blocks as b, i (i)}
        <span
          class={['block', { on: b === current }]}
          style:left="{pct(b.from)}%"
          style:width="{pct(b.to) - pct(b.from)}%"
          title={b.label}><span class="label">{b.label}</span></span
        >
      {/each}
      <span class="past" style:width="{pct(minute)}%"></span>
    </div>
    {#if minute >= from && minute <= to}<span class="now" style:left="{pct(minute)}%"></span>{/if}
  </div>
  {#if p.hours}
    <div class="hours" aria-hidden="true">
      {#each ticks as k (k.h)}
        <span style:left="{pct(k.h * 60)}%">{k.text}</span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .timeline { width: 26em; font-size: 0.16em; line-height: 1; padding: 0 0.4em; text-align: left; }
  .timeline.edge { width: 24em; font-size: 0.75em; }
  .head {
    margin-bottom: 0.55em;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .head b { color: var(--ink); font-weight: 600; }
  .bar { position: relative; }
  .track {
    position: relative;
    height: 1.9em;
    border-radius: 0.45em;
    overflow: hidden;
    background: color-mix(in srgb, var(--ink) 6%, transparent);
  }
  .light {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--ink) 9%, transparent);
  }
  .block {
    position: absolute;
    top: 0.22em;
    bottom: 0.22em;
    container-type: inline-size;
    border-radius: 0.3em;
    border-left: 0.12em solid transparent;
    background: color-mix(in srgb, var(--accent-c, var(--ink)) 26%, transparent);
    background-clip: padding-box;
    display: flex;
    align-items: center;
  }
  .label {
    padding: 0 0.45em;
    font-size: 0.72em;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @container (width < 2.6em) {
    .label { visibility: hidden; }
  }
  .block.on { background: var(--accent-c, var(--ink)); background-clip: padding-box; }
  .block.on .label { color: var(--paper); font-weight: 600; }
  .past {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--paper) 50%, transparent);
  }
  .now {
    position: absolute;
    top: -0.3em;
    bottom: -0.3em;
    width: 0.2em;
    margin-left: -0.1em;
    border-radius: 1em;
    background: var(--ink);
    box-shadow: 0 0 0 0.08em var(--paper);
  }
  .hours { position: relative; height: 1.2em; margin-top: 0.45em; color: var(--muted); font-size: 0.72em; font-variant-numeric: tabular-nums; }
  .hours span { position: absolute; translate: -50% 0; }
</style>
