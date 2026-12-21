<!-- What the sky holds tonight where the zone is, all worked out on the device: golden hour, the moon, planets, the next meteor shower and eclipse. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { fmt, parts, zoneTz } from '../../lib/time';
  import { placeOf } from '../../lib/days';
  import { solarElevation } from '../../lib/sun';
  import { moonPath, moonPhase } from '../../lib/moon';
  import { goldenHour, moonLit, moonTimes, nextEclipse, nextShower, nightfall, planetsUp } from '../../lib/astro';
  import type { Zone } from '../../lib/schema';
  import type { SkyProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: SkyProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const tz = $derived(zoneTz(zone));
  const at = $derived(placeOf(zone, tz));

  const time = $derived(fmt(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz }));
  const range = (a: number, b: number) => {
    try {
      return time.formatRange(a, b);
    } catch {
      return `${time.format(a)} – ${time.format(b)}`;
    }
  };
  // "Tonight", "tomorrow", a weekday within the week, else a date (with the year once it is not this one).
  const when = (d: Date, days: number, thisYear: number, zone = tz) => {
    if (days === 0) return 'tonight';
    if (days === 1) return 'tomorrow';
    if (days < 7) return fmt(undefined, { weekday: 'long', timeZone: zone }).format(d);
    const year = d.getUTCFullYear() === thisYear ? undefined : 'numeric';
    return fmt(undefined, { month: 'short', day: 'numeric', year, timeZone: zone }).format(d);
  };

  // Worked out again once a minute: a few hundred small sums.
  const minute = $derived(Math.floor(ticker.now / 60_000));
  const lines = $derived.by(() => {
    const t = minute * 60_000;
    if (!at) return null;
    const { lat, lon } = at;
    const out: { k: string; label: string; text: string }[] = [];
    const today = parts(new Date(t), tz);
    const year = today.y;

    if (p.golden) {
      const g = goldenHour(t, lat, lon);
      if (g) {
        const days = parts(new Date(g.start), tz).d !== today.d && !g.now;
        out.push({
          k: 'golden',
          label: 'Golden hour',
          text: g.now ? `Now, until ${time.format(g.end)}` : `${days ? 'Tomorrow ' : ''}${range(g.start, g.end)}`,
        });
      }
    }
    if (p.moon) {
      const m = moonTimes(t, lat, lon);
      const next = m.up ? (m.set ? `sets ${time.format(m.set)}` : 'up all night') : m.rise ? `rises ${time.format(m.rise)}` : 'stays down';
      out.push({ k: 'moon', label: 'Moon', text: `${moonPhase(t).name}, ${Math.round(moonLit(t) * 100)}% · ${next}` });
    }
    if (p.planets) {
      const dark = solarElevation(new Date(t), lat, lon) < -12;
      const nf = dark ? t : nightfall(t, lat, lon);
      const up = nf === null ? [] : planetsUp(nf, lat, lon).slice(0, 4);
      out.push({
        k: 'planets',
        label: dark ? 'Up now' : 'After dark',
        text: nf === null ? 'The sky stays light tonight' : up.length ? up.map((u) => `${u.name} ${u.dir}`).join(' · ') : 'No bright planets',
      });
    }
    if (p.meteors) {
      const s = nextShower(today);
      const peak = s.days < 0 ? 'peaked last night' : `peak ${when(s.peak, s.days, year, 'UTC')}`;
      out.push({ k: 'meteors', label: 'Meteors', text: `${s.name} ${peak}, up to ${s.rate} an hour` });
    }
    if (p.eclipses) {
      const e = nextEclipse(t, lat, lon);
      if (e) {
        // A lunar one by the place's calendar ("tonight"); a solar one by its date.
        const zone = e.body === 'sun' ? 'UTC' : tz;
        const on = parts(e.at, zone);
        const days = Math.round((Date.UTC(on.y, on.mo - 1, on.d) - Date.UTC(today.y, today.mo - 1, today.d)) / 86_400_000);
        const date = when(e.at, e.body === 'moon' && days < 2 ? days : 7, year, zone);
        const kind = `${e.kind} ${e.body === 'sun' ? 'solar' : 'lunar'}`;
        out.push({ k: 'eclipse', label: 'Eclipse', text: `${kind}, ${date} · ${e.here ? 'seen here' : e.where}` });
      }
    }
    return out;
  });
  const phase = $derived(moonPhase(minute * 60_000));
  const south = $derived((at?.lat ?? 1) < 0);
</script>

<div class={['sky', { edge }]}>
  {#if p.heading}
    <div class="title">
      <svg viewBox="-11 -11 22 22" aria-hidden="true">
        <circle r="10" />
        <path d={moonPath(phase.cycle, 10)} transform={south ? 'scale(-1 1)' : undefined} />
      </svg>
      Sky tonight
    </div>
  {/if}
  {#if lines}
    <dl>
      {#each lines as l (l.k)}
        <dt>{l.label}</dt>
        <dd>{l.text}</dd>
      {/each}
    </dl>
  {:else}
    <p class="none">Choose a city under Where to see its sky.</p>
  {/if}
</div>

<style>
  .sky { font-size: 0.13em; line-height: 1.25; text-align: left; max-width: 34em; }
  .sky.edge { font-size: 0.72em; max-width: 26em; }
  .title { display: flex; align-items: center; gap: 0.45em; font-weight: 600; margin-bottom: 0.7em; }
  svg { width: 1.05em; height: 1.05em; flex: none; }
  circle { fill: var(--faint); }
  path { fill: var(--accent-c, var(--ink)); }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.45em 1.1em; margin: 0; }
  dt { color: var(--muted); }
  dd { margin: 0; white-space: normal; text-wrap: pretty; }
  .none { margin: 0; color: var(--muted); }
</style>
