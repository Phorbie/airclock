<!--
  The weather's extras, loaded only when one is on: feels like, rain chance,
  UV and air quality on one line, the next 24 hours, the days ahead, the sun's
  arc and the moon. Previews show sample values.
-->
<script module lang="ts">
  import type { Place } from '../../lib/schema';
  import { fromAirClock } from '../../lib/weather-source';

  const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
  const airCache = new Map<string, { v: number | null; at: number }>();

  /** The air quality index where the place is: the US scale or the European one. */
  async function airAt(place: Place, us: boolean): Promise<number | null> {
    const key = `${place.lat},${place.lon},${us}`;
    const hit = airCache.get(key);
    if (hit && Date.now() - hit.at < 30 * 60000) return hit.v;
    try {
      const url = fromAirClock()
        ? `/api/weather/air?lat=${place.lat}&lon=${place.lon}`
        : `${AIR}?latitude=${place.lat}&longitude=${place.lon}&current=${us ? 'us_aqi' : 'european_aqi'}`;
      const j = await (await fetch(url)).json();
      const v = j.current?.[us ? 'us_aqi' : 'european_aqi'];
      const out = typeof v === 'number' ? Math.round(v) : null;
      airCache.set(key, { v: out, at: Date.now() });
      return out;
    } catch {
      return hit?.v ?? null;
    }
  }

  const band = (v: number, steps: number[], names: string[]) => names[steps.findIndex((s) => v <= s)] ?? names[names.length - 1];
  const airWord = (v: number, us: boolean) =>
    us
      ? band(v, [50, 100, 150, 200, 300], ['Good', 'Moderate', 'Unhealthy for some', 'Unhealthy', 'Very unhealthy', 'Hazardous'])
      : band(v, [20, 40, 60, 80, 100], ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor', 'Extremely poor']);
  const uvWord = (v: number) => band(v, [2, 5, 7, 10], ['', 'Moderate', 'High', 'Very high', 'Extreme']);
  /** Degrees with a true minus sign. */
  const deg = (n: number) => (n < 0 ? '−' : '') + Math.abs(n) + '°';
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { fmt } from '../../lib/time';
  import { describeCode } from '../../lib/wmo';
  import { moonPath, moonPhase } from '../../lib/moon';
  import type { WeatherProps } from '../../lib/schema';
  import type { Reading } from '../../lib/weather.svelte';
  import WeatherIcon from './WeatherIcon.svelte';
  const ticker = useTicker();

  let { p, r, preview, place, units }: { p: WeatherProps; r: Reading; preview: boolean; place: Place | null; units: string } =
    $props();

  onMount(() => ticker.use());
  const minute = $derived(Math.floor(ticker.now / 60000));

  // Previews have no forecast: a plausible one.
  function sample(): Pick<Reading, 'hourly' | 'daily' | 'feels' | 'offset'> {
    const start = new Date(minute * 60000);
    const iso = (d: Date) => d.toISOString().slice(0, 16);
    const hours = Array.from({ length: 24 }, (_, i) => new Date(start.getTime() + i * 3600000));
    return {
      feels: r.temp - 2,
      offset: -start.getTimezoneOffset() * 60,
      hourly: {
        time: hours.map(iso),
        temperature_2m: hours.map((_, i) => r.temp - 3 + 4 * Math.cos((i + 4) / 3.8)),
        precipitation_probability: hours.map((_, i) => [0, 0, 5, 10, 30, 60, 70, 40, 20, 10][i % 10]),
        uv_index: hours.map((_, i) => Math.max(0, 3 - i)),
      },
      daily: {
        time: Array.from({ length: 8 }, (_, i) => iso(new Date(start.getTime() + i * 86400000)).slice(0, 10)),
        weather_code: [2, 3, 61, 1, 0, 3, 80, 2],
        temperature_2m_max: [19, 17, 14, 16, 20, 18, 15, 17],
        temperature_2m_min: [11, 10, 9, 8, 12, 11, 9, 10],
        precipitation_probability_max: [10, 30, 80, 20, 0, 10, 60, 20],
      },
    };
  }
  const x = $derived(preview && !r.hourly ? { ...r, ...sample() } : r);
  const us = $derived(units === 'f');

  // One line of details.
  let aqi = $state<number | null>(null);
  $effect(() => {
    if (!p.air) return;
    if (preview) return void (aqi = us ? 42 : 24);
    if (!place) return;
    const pl = place, u = us;
    const get = async () => (aqi = await airAt(pl, u));
    get();
    const id = setInterval(get, 30 * 60000);
    return () => clearInterval(id);
  });
  const rainNow = $derived(x.hourly?.precipitation_probability?.[0] ?? x.daily?.precipitation_probability_max?.[0]);
  const uvNow = $derived(x.hourly?.uv_index?.[0]);
  const details = $derived(
    [
      p.feels && x.feels !== undefined && `Feels ${deg(x.feels)}`,
      p.rain && rainNow !== undefined && `Rain ${Math.round(rainNow)}%`,
      p.uv && uvNow !== undefined && `UV ${Math.round(uvNow)} ${uvWord(Math.round(uvNow))}`.trim(),
      p.air && aqi !== null && `Air ${aqi} ${airWord(aqi, us)}`,
    ].filter(Boolean) as string[],
  );

  const hourName = (h: number) => fmt(undefined, { hour: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, h));
  const timeName = (hm: string) => {
    const [h, m] = hm.split(':').map(Number);
    return fmt(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, h, m));
  };

  // The next 24 hours: temperature as a line, rain chance as bars.
  const spark = $derived.by(() => {
    const h = x.hourly;
    if (!p.hourly || !h?.temperature_2m?.length) return null;
    const T = h.temperature_2m.slice(0, 24).map((t) => (Number.isFinite(t) ? t : NaN));
    const n = T.length;
    const ok = T.filter(Number.isFinite);
    if (n < 2 || !ok.length) return null;
    const lo = Math.min(...ok), hi = Math.max(...ok), span = Math.max(hi - lo, 4);
    const X = (i: number) => 4 + (i * 132) / (n - 1);
    const Y = (t: number) => 8 + (1 - (t - lo) / span) * 12;
    const pts = T.map((t, i) => (Number.isFinite(t) ? `${X(i).toFixed(1)},${Y(t).toFixed(1)}` : '')).filter(Boolean).join(' ');
    const iHi = T.indexOf(hi), iLo = T.indexOf(lo);
    return {
      pts,
      area: `4,21 ${pts} ${X(n - 1).toFixed(1)},21`,
      bars: (h.precipitation_probability ?? []).slice(0, n).map((v, i) => ({ x: X(i) - 1.7, h: (Math.max(0, v || 0) / 100) * 8 })),
      ticks: h.time
        .slice(0, n)
        .map((s, i) => ({ i, h: +s.slice(11, 13) }))
        .filter((k) => k.h % 6 === 0)
        .map((k) => ({ x: X(k.i), text: hourName(k.h) })),
      hi: { x: X(iHi), y: Y(hi), t: Math.round(hi) },
      lo: { x: X(iLo), y: Y(lo), t: Math.round(lo) },
    };
  });

  const dayName = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return fmt(undefined, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
  };
  const days = $derived.by(() => {
    const d = x.daily;
    if (!p.days || !d?.time) return [];
    return d.time.slice(1, 1 + p.days).map((t, k) => {
      const i = k + 1;
      return {
        t,
        name: dayName(t),
        icon: describeCode(d.weather_code[i]).icon,
        hi: Math.round(d.temperature_2m_max[i]),
        lo: Math.round(d.temperature_2m_min[i]),
        rain: d.precipitation_probability_max?.[i] ?? 0,
      };
    });
  });

  // Where the sun is between sunrise and sunset, in the place's own time.
  const toMin = (hm: string | null) => (hm ? +hm.slice(0, 2) * 60 + +hm.slice(3, 5) : NaN);
  const arc = $derived.by(() => {
    const rise = toMin(x.sunrise), set = toMin(x.sunset);
    if (!p.arc || !(set > rise)) return null;
    const offset = x.offset ?? -new Date().getTimezoneOffset() * 60;
    const now = ((((minute + offset / 60) % 1440) + 1440) % 1440);
    const s = (now - rise) / (set - rise);
    const up = s >= 0 && s <= 1;
    const a = Math.PI * Math.min(1, Math.max(0, s));
    const sx = 60 - 50 * Math.cos(a), sy = 40 - 30 * Math.sin(a);
    return { up, sx, sy, past: s <= 0 ? '' : `M10 40A50 30 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}`, rise: timeName(x.sunrise!), set: timeName(x.sunset!) };
  });

  const moon = $derived(p.moon ? moonPhase(Math.floor(minute / 60) * 3600000) : null);
  const south = $derived((place?.lat ?? (typeof p.place === 'object' ? p.place.lat : 1) ?? 1) < 0);
</script>

{#if details.length}
  <div class="line details">
    {#each details as d (d)}<span>{d}</span>{/each}
  </div>
{/if}

{#if spark}
  <svg class="spark" viewBox="0 0 140 46" role="img" aria-label="Next 24 hours: {spark.lo.t}° to {spark.hi.t}°">
    <polygon class="area" points={spark.area} />
    <polyline class="temp" points={spark.pts} />
    {#each spark.bars as b, i (i)}
      {#if b.h > 0.2}<rect class="rain" x={b.x} y={37 - b.h} width="3.4" height={b.h} rx="0.8" />{/if}
    {/each}
    <circle class="dot" cx={spark.hi.x} cy={spark.hi.y} r="1.6" />
    <text x={Math.min(132, Math.max(8, spark.hi.x))} y={spark.hi.y - 3} text-anchor="middle">{deg(spark.hi.t)}</text>
    {#if spark.lo.x !== spark.hi.x}
      <circle class="dot" cx={spark.lo.x} cy={spark.lo.y} r="1.6" />
      <text x={Math.min(132, Math.max(8, spark.lo.x))} y={spark.lo.y + 6.6} text-anchor="middle">{deg(spark.lo.t)}</text>
    {/if}
    {#each spark.ticks as k (k.x)}
      <text class="tick" x={Math.min(130, Math.max(10, k.x))} y="45" text-anchor="middle">{k.text}</text>
    {/each}
  </svg>
{/if}

{#if days.length}
  <div class="days">
    {#each days as d (d.t)}
      <div class="day" title={d.rain ? `Rain ${d.rain}%` : undefined}>
        <span class="dn">{d.name}</span>
        <span class="di"><WeatherIcon kind={d.icon} style={p.iconStyle} /></span>
        <span class="hi">{deg(d.hi)}</span>
        <span class="lo">{deg(d.lo)}</span>
      </div>
    {/each}
  </div>
{/if}

{#if arc}
  <div class="arc">
    <svg viewBox="0 0 120 44" role="img" aria-label="Sunrise {arc.rise}, sunset {arc.set}">
      <line class="horizon" x1="2" y1="40" x2="118" y2="40" />
      <path class="path" d="M10 40A50 30 0 0 1 110 40" />
      {#if arc.past}<path class="done" d={arc.past} />{/if}
      {#if arc.up}<circle class="sun" cx={arc.sx} cy={arc.sy} r="4.2" />{/if}
    </svg>
    <div class="ends"><span>↑ {arc.rise}</span><span>↓ {arc.set}</span></div>
  </div>
{/if}

{#if moon}
  <div class="line moon">
    <svg viewBox="-11 -11 22 22" aria-hidden="true">
      <circle class="dark" r="10" />
      <path class="lit" d={moonPath(moon.cycle, 10)} transform={south ? 'scale(-1 1)' : undefined} />
    </svg>
    <span>{moon.name}</span>
  </div>
{/if}

<style>
  .line { font-size: 0.8em; color: var(--muted); margin-top: 0.25em; }
  .details { display: flex; gap: 0.75em; font-variant-numeric: tabular-nums; }
  .spark { width: 14em; height: 4.6em; margin-top: 0.5em; overflow: visible; }
  .spark text { font-size: 6.2px; fill: var(--muted); font-variant-numeric: tabular-nums; }
  .spark .tick { fill: var(--faint); }
  .area { fill: color-mix(in srgb, var(--ink) 7%, transparent); }
  .temp { fill: none; stroke: var(--ink); stroke-width: 1.3; stroke-linejoin: round; stroke-linecap: round; }
  .dot { fill: var(--ink); }
  .rain { fill: color-mix(in srgb, var(--accent-c, #4da3ff) 70%, transparent); }
  .days { display: flex; gap: 0.9em; margin-top: 0.55em; font-variant-numeric: tabular-nums; }
  .day { display: grid; justify-items: center; gap: 0.15em; }
  .dn { font-size: 0.8em; color: var(--muted); }
  .di { font-size: 1.25em; display: inline-flex; }
  .hi { font-size: 0.85em; }
  .lo { font-size: 0.8em; color: var(--muted); }
  .arc { width: 11em; margin-top: 0.5em; }
  .arc svg { width: 100%; height: auto; display: block; overflow: visible; }
  .horizon { stroke: var(--faint); stroke-width: 0.8; }
  .path { fill: none; stroke: var(--faint); stroke-width: 1; stroke-dasharray: 2 2.5; }
  .done { fill: none; stroke: color-mix(in srgb, var(--accent-c, #f5b942) 80%, transparent); stroke-width: 1.4; stroke-linecap: round; }
  .sun { fill: var(--accent-c, #f5b942); }
  .ends { display: flex; justify-content: space-between; font-size: 0.72em; color: var(--muted); margin-top: 0.2em; font-variant-numeric: tabular-nums; }
  .moon { display: flex; align-items: center; gap: 0.45em; }
  .moon svg { width: 1.3em; height: 1.3em; }
  .dark { fill: color-mix(in srgb, var(--ink) 14%, transparent); }
  .lit { fill: color-mix(in srgb, var(--ink) 88%, transparent); }
</style>
