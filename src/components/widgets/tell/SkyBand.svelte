<!--
  Sky band: today as one band, midnight to midnight, colored as the sky is
  at the clock's place hour by hour, from the sun's real height. A marker
  stands at now. The marks are the hours under the band and the times of
  sunrise and sunset where its color turns.
-->
<script lang="ts">
  import { useTicker } from '../../../lib/ticker.svelte';
  import { CITIES } from '../../../lib/cities';
  import { solarElevation } from '../../../lib/sun';
  import { skyAt } from '../../../lib/sky';
  import { bandAt } from '../../../lib/tell';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  const ticker = useTicker();

  let props: FaceProps = $props();
  const { t, p, h12, place } = $derived(props);
  const marks = $derived(p.reading !== 'art');

  // Midnight in the clock's zone, as an instant, and the zone's offset to guess a longitude by.
  const start = $derived(ticker.now - ((t.h * 60 + t.mi) * 60 + t.s) * 1000);
  const offset = $derived(Math.round((Date.UTC(t.y, t.mo - 1, t.d, t.h, t.mi, t.s) - ticker.now) / 900000) / 4);
  // A zone picked without a city still has one in the table to take the sun from.
  const spot = $derived(
    place?.lat !== undefined ? place : CITIES.find((c) => typeof p.zone === 'object' && c.tz === p.zone.tz && c.lat !== undefined),
  );
  const lat = $derived(spot?.lat ?? 40);
  const lon = $derived(spot?.lon ?? offset * 15);

  /** The sun's height every 5 minutes of today: worked out again only when the day or the place changes (below). */
  const day = $derived.by(() => {
    const els = Array.from({ length: 289 }, (_, k) => solarElevation(new Date(start + k * 300000), lat, lon));
    const stops = els.filter((_, k) => k % 3 === 0).map((el, i, all) => ({ at: i / (all.length - 1), color: skyAt(el).horizon }));
    // Where the sun crosses the horizon (its upper edge, -0.833°), to the minute.
    const cross: { f: number; up: boolean }[] = [];
    for (let k = 1; k < els.length; k++) {
      const a = els[k - 1] + 0.833, b = els[k] + 0.833;
      if (a < 0 !== b < 0) cross.push({ f: (k - 1 + a / (a - b)) / 288, up: b > a });
    }
    return { stops, cross };
  });
  const dayKey = $derived(`${t.y}-${t.mo}-${t.d}|${lat}|${lon}`);
  let cache = { key: '', value: { stops: [] as { at: number; color: string }[], cross: [] as { f: number; up: boolean }[] } };
  const sky = $derived.by(() => {
    if (cache.key !== dayKey) cache = { key: dayKey, value: day };
    return cache.value;
  });

  const now = $derived(bandAt(t));
  const X0 = 6, BW = 228, Y = 14, BH = 13;
  const x = (f: number) => X0 + BW * f;
  const hourLabel = (h: number) => (h12 ? (h % 12 || 12) + (h % 24 < 12 ? 'a' : 'p') : String(h));
  const clockAt = (f: number) => {
    const m = Math.round(f * 1440) % 1440;
    const d = digital({ ...t, h: Math.floor(m / 60), mi: m % 60, s: 0 }, { h12, pad: false });
    return `${d.hh}:${d.mm}${d.ap ? ' ' + d.ap : ''}`;
  };
  const uid = 'sb' + Math.random().toString(36).slice(2, 8);
</script>

<Reading {...props}>
  <svg class="skyband" viewBox="0 {marks ? 0 : 8} 240 {marks ? 44 : 25}">
    <defs>
      <linearGradient id="{uid}-g">
        {#each sky.stops as s (s.at)}<stop offset={s.at} stop-color={s.color} />{/each}
      </linearGradient>
      <clipPath id="{uid}-c"><rect x={X0} y={Y} width={BW} height={BH} rx={BH / 2} /></clipPath>
    </defs>
    <rect class="band" x={X0} y={Y} width={BW} height={BH} rx={BH / 2} fill="url(#{uid}-g)" />
    <!-- The part of the day gone is a little dimmer. -->
    <rect class="gone" x={X0} y={Y} width={x(now) - X0} height={BH} clip-path="url(#{uid}-c)" />
    {#if marks}
      {#each Array.from({ length: 25 }, (_, h) => h) as h}
        <line class={['tick', { major: h % 6 === 0 }]} x1={x(h / 24)} x2={x(h / 24)} y1={Y + BH + 1.2} y2={Y + BH + (h % 6 === 0 ? 4.4 : 2.6)} />
      {/each}
      {#each [0, 6, 12, 18, 24] as h}
        <text x={x(h / 24)} y={Y + BH + 11}>{hourLabel(h)}</text>
      {/each}
      {#each sky.cross as c (c.f)}
        <line class="turn" x1={x(c.f)} x2={x(c.f)} y1={Y - 1.5} y2={Y + 2} />
        <text class="sun" x={x(c.f)} y={Y - 3.6}>{c.up ? '↑' : '↓'} {clockAt(c.f)}</text>
      {/each}
    {/if}
    <!-- Now: a line across the band, haloed so it shows on any sky, clear of the labels above. -->
    <g class="now" transform="translate({x(now)} 0)">
      <line class="halo" y1={Y - 1.6} y2={Y + BH + 1.6} />
      <line y1={Y - 1.6} y2={Y + BH + 1.6} />
    </g>
  </svg>
</Reading>

<style>
  .skyband { display: block; width: 8em; height: auto; overflow: visible; }
  .band { stroke: var(--faint); stroke-width: 0.6; }
  .gone { fill: #000; opacity: 0.22; }
  .now line { stroke: var(--ink); stroke-width: 1.6; stroke-linecap: round; }
  .now .halo { stroke: var(--paper); stroke-width: 3.4; opacity: 0.7; }
  .tick { stroke: var(--muted); stroke-width: 0.45; }
  .tick.major { stroke-width: 0.8; }
  .turn { stroke: var(--accent); stroke-width: 0.8; }
  text {
    fill: var(--muted);
    font-size: 5.4px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .sun { fill: var(--ink); font-size: 4.8px; }
</style>
