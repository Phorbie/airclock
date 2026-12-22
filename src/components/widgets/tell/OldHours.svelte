<!--
  Old hours: day and night each split into twelve unequal hours, from the
  real sunrise and sunset where the clock is, so summer days have long hours
  and short nights short ones. The ring is the 24 hours of the clock round
  now, midnight at the bottom, cut into the old hours. The middle names the
  hour: the planet that rules it, Japan's temple hour with its animal and
  bells, or the monastic hour last prayed, and how far through it.
-->
<script lang="ts">
  import { useTicker } from '../../../lib/ticker.svelte';
  import { spotOf, zoneOffset } from '../../../lib/spot';
  import { polar } from '../../../lib/tell-shape';
  import {
    OFFICES, TEMPLE, officeOf, oldHour, ordinal, rulerOf, sunTurns, templeOf, weekdayOf, type OldPlanet, type Turn,
  } from '../../../lib/tell-sun';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  const ticker = useTicker();

  let props: FaceProps = $props();
  const { t, p, place } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const kind = $derived(String(p.old));

  const R = 42, W = 7;
  const offset = $derived(zoneOffset(t, ticker.now));
  const spot = $derived(spotOf(place, p.zone, offset));

  // Sunrises and sunsets 30 hours either side, worked out again once an hour.
  const key = $derived(`${Math.floor(ticker.now / 3600_000)}|${spot.lat}|${spot.lon}`);
  let cache = { key: '', turns: [] as Turn[] };
  const turns = $derived.by(() => {
    if (cache.key !== key) cache = { key, turns: sunTurns(Math.floor(ticker.now / 3600_000) * 3600_000 - 30 * 3600_000, 61, spot.lat, spot.lon) };
    return cache.turns;
  });
  const now = $derived(ticker.now);
  const hour = $derived(oldHour(now, spot.lat, spot.lon, offset, turns));
  const weekday = $derived(weekdayOf(hour.dawn, offset));
  /** Hours from the day's sunrise, 0–23. */
  const fromDawn = $derived(hour.index + (hour.day ? 0 : 12));

  /** Where an instant sits on the ring: its clock time, midnight at the bottom. */
  const angleOf = (u: number) => ((((u + offset) % 86400_000) + 86400_000) % 86400_000) / 240_000 + 180;

  interface Seg { a: number; b: number; day: boolean; index: number; dawn: number; now: boolean }
  /** The old hours in the 24 hours round now, each as an arc of the ring. */
  const segments = $derived.by(() => {
    const lo = now - 12 * 3600_000, hi = now + 12 * 3600_000;
    const out: Seg[] = [];
    // The day and night spans: between turns, or 12 equal hours from 6 and 18 where the sun neither rises nor sets.
    let spans: { from: number; to: number; day: boolean }[] = [];
    if (hour.even) {
      for (let k = -2; k <= 2; k++) spans.push({ from: hour.from + k * 12 * 3600_000, to: hour.from + (k + 1) * 12 * 3600_000, day: k % 2 === 0 ? hour.day : !hour.day });
    } else {
      for (let i = 0; i < turns.length - 1; i++) {
        if (turns[i].up !== turns[i + 1].up) spans.push({ from: turns[i].t, to: turns[i + 1].t, day: turns[i].up });
      }
    }
    for (const s of spans) {
      const len = (s.to - s.from) / 12;
      const dawn = s.day ? s.from : s.from - 12 * len;
      for (let k = 0; k < 12; k++) {
        const a = s.from + k * len, b = a + len;
        if (b <= lo || a >= hi) continue;
        out.push({ a: Math.max(a, lo), b: Math.min(b, hi), day: s.day, index: k, dawn, now: a <= now && now < b });
      }
    }
    return out;
  });
  const arc = (from: number, to: number, r0: number, r1: number) => {
    const a = angleOf(from), span = (to - from) / 240_000;
    const b = a + span;
    const p1 = polar(r1, a), p2 = polar(r1, b), p3 = polar(r0, b), p4 = polar(r0, a);
    const big = span > 180 ? 1 : 0;
    return `M${p1.x} ${p1.y}A${r1} ${r1} 0 ${big} 1 ${p2.x} ${p2.y}L${p3.x} ${p3.y}A${r0} ${r0} 0 ${big} 0 ${p4.x} ${p4.y}Z`;
  };
  const mid = (s: Seg) => angleOf(s.a) + (s.b - s.a) / 480_000;
  const wide = (s: Seg) => (s.b - s.a) / 240_000 >= 7.5;

  const planet = $derived(rulerOf(weekday, fromDawn));
  const temple = $derived(TEMPLE[templeOf(hour)]);
  const office = $derived(officeOf(hour));
  const minutesEach = $derived(Math.round((hour.to - hour.from) / 12 / 60_000));
  const nowAt = $derived(polar(R + W / 2 + 2.4, angleOf(now)));
  const nowIn = $derived(polar(R - W / 2 - 2.4, angleOf(now)));

  /** The planets' signs, drawn in a box 12 across so no font is needed. */
  const SIGNS: Record<OldPlanet, string> = {
    Sun: 'M4.2 0A4.2 4.2 0 1 1 -4.2 0A4.2 4.2 0 1 1 4.2 0M0.9 0A0.9 0.9 0 1 1 -0.9 0A0.9 0.9 0 1 1 0.9 0',
    Moon: 'M1.4 -4.6A4.8 4.8 0 1 0 1.4 4.6A3.7 3.7 0 1 1 1.4 -4.6Z',
    Mercury: 'M2.5 -1A2.5 2.5 0 1 1 -2.5 -1A2.5 2.5 0 1 1 2.5 -1M0 1.5V5.6M-1.8 3.7H1.8M-2.4 -5.6A2.6 2.6 0 0 0 2.4 -5.6',
    Venus: 'M2.9 -2A2.9 2.9 0 1 1 -2.9 -2A2.9 2.9 0 1 1 2.9 -2M0 0.9V5.6M-2 3.4H2',
    Mars: 'M1.9 1.2A2.9 2.9 0 1 1 -3.9 1.2A2.9 2.9 0 1 1 1.9 1.2M1 -0.9L4.4 -4.3M1.6 -4.3H4.4V-1.5',
    Jupiter: 'M-3.8 -3.4C-2.6 -5.6 0.2 -5 -0.4 -2.4C-0.9 -0.4 -2.6 0.8 -3.8 1.4H4M1.8 -5V5.4',
    Saturn: 'M-1.4 -5.4V3.4M-3.4 -3.6H0.6M-1.4 -0.2C0.4 -2.4 3.6 -1.6 2.8 1.2C2.4 2.6 1.4 3.6 2.8 5.4',
  };
  const ABBR: Record<string, string> = { Compline: 'Co', Vigils: 'Vi', Lauds: 'La', Prime: 'Pr', Terce: 'Te', Sext: 'Se', None: 'No', Vespers: 'Ve' };
  const segLength = $derived((hour.to - hour.from) / 12);
</script>

<Reading {...props}>
  <svg class="oldhours" viewBox="-62 -62 124 {marks ? 134 : 124}">
    {#each segments as s, i (i)}
      <path class={['seg', s.day ? 'day' : 'night', { odd: s.index % 2 === 1, now: s.now }]} d={arc(s.a, s.b, R - W / 2, R + W / 2)} />
    {/each}
    <path class="hand" d="M{nowIn.x} {nowIn.y}L{nowAt.x} {nowAt.y}" />
    {#if marks}
      {#each segments as s, i (i)}
        {#if kind === 'planets' && wide(s)}
          {const at = $derived(polar(R + W / 2 + 6.2, mid(s)))}
          <path class="sign small" d={SIGNS[rulerOf(weekdayOf(s.dawn, offset), s.index + (s.day ? 0 : 12))]} transform="translate({at.x} {at.y}) scale(0.5)" />
        {:else if kind === 'temple' && s.index % 2 === 0 && s.b - s.a > segLength * 0.6}
          {const at = $derived(polar(R + W / 2 + 6.6, angleOf(s.a) + (2 * (s.b - s.a)) / 480_000))}
          <text class="kanji small" x={at.x} y={at.y + 2.2}>{TEMPLE[(s.day ? 0 : 6) + s.index / 2].sign}</text>
        {:else if kind === 'monastic'}
          {const o = $derived(OFFICES.find((x) => x.at === s.index + (s.day ? 12 : 0)))}
          {#if o}
            {const at = $derived(polar(R + W / 2 + 5.6, angleOf(s.a)))}
            <text class="abbr" x={at.x} y={at.y + 1.5}>{ABBR[o.name]}</text>
          {/if}
        {/if}
      {/each}
    {/if}
    <!-- The hour now, in the middle. -->
    {#if kind === 'temple'}
      <text class="kanji big" x="0" y="2">{temple.sign}</text>
      <text class="name" x="0" y="13">{temple.animal}</text>
      {#each Array.from({ length: temple.bells }, (_, k) => k) as k (k)}
        <circle class="bell" cx={(k - (temple.bells - 1) / 2) * 3.2} cy="18.6" r="1.05" />
      {/each}
    {:else if kind === 'monastic'}
      <text class="office" x="0" y="-1">{office.name}</text>
      <text class="sub" x="0" y="8">the {ordinal(hour.index + 1)} hour of the {hour.day ? 'day' : 'night'}</text>
    {:else}
      <path class="sign big" d={SIGNS[planet]} transform="translate(0 -6) scale(1.55)" />
      <text class="name" x="0" y="12.5">{planet}</text>
      <text class="sub" x="0" y="19">{ordinal(hour.index + 1)} hour of the {hour.day ? 'day' : 'night'}</text>
    {/if}
    <rect class="track" x="-13" y="23" width="26" height="1.8" rx="0.9" />
    <rect class="through" x="-13" y="23" width={26 * hour.frac} height="1.8" rx="0.9" />
    {#if marks}
      <text class="caption" x="0" y="68">
        {hour.even ? 'no sunrise or sunset today: hours from 6 and 18' : `hours of ${minutesEach} minutes ${hour.day ? 'today' : 'tonight'}`}
      </text>
    {/if}
  </svg>
</Reading>

<style>
  .oldhours { display: block; width: 3.6em; height: auto; overflow: visible; }
  /* Day gold and night blue whatever the theme, so neither reads as the other. */
  .seg { stroke: var(--paper); stroke-width: 0.6; }
  .day { fill: #e8b94f; opacity: 0.8; }
  .day.odd { opacity: 0.62; }
  .night { fill: #3c4f8f; opacity: 0.8; }
  .night.odd { opacity: 0.62; }
  .seg.now { fill: var(--accent); opacity: 1; stroke: var(--ink); stroke-width: 0.8; }
  .hand { stroke: var(--ink); stroke-width: 1.2; stroke-linecap: round; }
  .sign { fill: none; stroke: var(--ink); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
  .sign.small { stroke: var(--muted); stroke-width: 1.6; }
  .sign.big { stroke-width: 0.9; }
  .bell { fill: var(--accent); }
  .track { fill: var(--faint); }
  .through { fill: var(--accent); }
  text {
    fill: var(--muted);
    font-family: var(--font);
    text-anchor: middle;
  }
  .kanji { font-family: 'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', serif; fill: var(--ink); }
  .kanji.big { font-size: 22px; }
  .kanji.small { font-size: 6px; fill: var(--muted); }
  .name { font-size: 6.4px; fill: var(--ink); }
  .office { font-size: 10px; fill: var(--ink); }
  .sub { font-size: 4.2px; }
  .abbr { font-size: 4.2px; }
  .caption { font-size: 4.4px; }
</style>
