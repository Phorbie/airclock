<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import {
    clockLabel,
    dayDiff,
    dayWord,
    formatDate,
    hoursFromLocal,
    localZone,
    parts,
    uses12h,
    zoneTz,
    type LabelStyle,
  } from '../../lib/time';
  import { daylight } from '../../lib/sun';
  import { CITIES } from '../../lib/cities';
  import type { ClockProps, Place } from '../../lib/schema';
  import { faceKey, faceNow, loadFace } from './faces';
  const ticker = useTicker();

  let {
    p,
    edge,
    several,
    lowPower,
  }: { p: ClockProps; edge: boolean; several: boolean; lowPower: boolean } = $props();

  onMount(() => ticker.use());

  const now = $derived(new Date(ticker.now));
  const tz = $derived(zoneTz(p.zone));
  // Local clocks borrow their coordinates from the device's time-zone city.
  const coords = $derived.by((): Place | undefined => {
    if (typeof p.zone === 'object') return p.zone.lat !== undefined ? p.zone : undefined;
    const tzLocal = localZone();
    return CITIES.find((c) => c.tz === tzLocal && c.lat !== undefined);
  });
  // Mars time and sidereal time come in a small chunk of their own, the first time a clock needs one.
  const mars = $derived(p.time === 'mars');
  let space = $state<typeof import('../../lib/space/times')>();
  $effect(() => {
    if (p.time !== 'earth' && !space) void import('../../lib/space/times').then((m) => (space = m));
  });
  const earth = $derived(parts(now, tz));
  // Sidereal time needs a longitude: the place's, or one guessed from the zone's offset.
  const t = $derived(p.time === 'earth' ? earth : space?.partsOn(p.time, now, earth, coords?.lon ?? -now.getTimezoneOffset() / 4));
  const zoneLabel = $derived(clockLabel(now, p.zone, p.labelStyle as LabelStyle, p.label, { several }));
  const label = $derived(mars ? p.label || 'Mars' : p.time === 'sidereal' && !p.label ? `Sidereal ${zoneLabel}`.trim() : zoneLabel);
  const diff = $derived(p.zone === 'local' || mars ? 0 : dayDiff(now, tz));
  const offset = $derived(p.hoursOffset && p.zone !== 'local' && !mars ? hoursFromLocal(now, tz) : '');
  const dayMark = $derived(p.dayOffset && p.date === 'none' && diff ? dayWord(diff) : '');
  const dateText = $derived(p.date === 'none' ? '' : mars ? (space?.solText(now) ?? '') : formatDate(now, tz, p.dateFormat));
  const sky = $derived(p.dayNight && coords && !mars ? daylight(now, coords.lat!, coords.lon!) : null);
  const offHours = $derived(p.workHours && (earth.h < 9 || earth.h >= 18 || earth.wd === 0 || earth.wd === 6));
  const seconds = $derived(p.seconds && !lowPower);
  // Mars time and star time are told on a 24-hour clock.
  const h12 = $derived(p.time === 'earth' && uses12h(p.hours));
  const hasMeta = $derived(!!(label || offset || dayMark || sky));

  // Faces other than plain digital arrive in their own chunk; the clock draws them once loaded.
  const face = $derived(faceKey(p, lowPower));
  let arrived = $state(0);
  const Face = $derived.by(() => (void arrived, faceNow(face)));
  $effect(() => {
    if (!faceNow(face)) void loadFace(face).then(() => arrived++);
  });
</script>

<div class={['clock', p.face, { edge, beside: p.date === 'beside', off: offHours }]}>
  {#if hasMeta}
    <div class="meta">
      {#if sky}
        <svg class="sky {sky}" viewBox="0 0 24 24" aria-label={sky}>
          {#if sky === 'day'}
            <circle cx="12" cy="12" r="5" />
            <g class="rays">
              {#each [0, 45, 90, 135, 180, 225, 270, 315] as a}
                <line x1="12" y1="2.5" x2="12" y2="4.5" transform="rotate({a} 12 12)" />
              {/each}
            </g>
          {:else if sky === 'twilight'}
            <path d="M4 16h16M6.5 16a5.5 5.5 0 0 1 11 0" />
            <line x1="12" y1="6" x2="12" y2="8" />
          {:else}
            <path d="M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z" />
          {/if}
        </svg>
      {/if}
      {#if label}<span class="label">{label}</span>{/if}
      {#if offset}<span class="aside">{offset}</span>{/if}
      {#if dayMark}<span class="aside">{dayMark}</span>{/if}
    </div>
  {/if}
  <div class="body">
    {#if Face && t}<Face {t} {p} {seconds} {h12} {lowPower} place={coords} />{/if}
    {#if dateText}<div class="date">{dateText}</div>{/if}
  </div>
</div>

<style>
  .clock {
    /* Sizes are relative to the clock's font-size: 1em is the height of the digits. */
    --meta: 0.16em;
    --date: 0.17em;
    display: flex;
    flex-direction: column;
    align-items: inherit;
    transition: opacity 600ms ease;
  }
  .clock.edge {
    font-size: 2.3em;
    --meta: 0.36em;
    --date: 0.36em;
  }
  .clock.analog, .clock.orbit { --meta: 0.42em; --date: 0.42em; }
  .clock.linear { --meta: 0.3em; --date: 0.3em; }
  .clock.word { --meta: 0.24em; --date: 0.24em; }
  .clock.binary { --meta: 0.2em; --date: 0.2em; }
  .clock.edge.analog, .clock.edge.orbit { font-size: 1em; --meta: 0.8em; --date: 0.8em; }
  .clock.edge.word { font-size: 2em; --meta: 0.4em; --date: 0.4em; }
  .clock.edge.binary { font-size: 1.6em; --meta: 0.45em; --date: 0.45em; }
  .clock.edge.linear { font-size: 1.2em; --meta: 0.7em; --date: 0.7em; }
  .off { opacity: 0.4; }
  .meta {
    display: flex;
    align-items: center;
    gap: 0.45em;
    font-size: var(--meta);
    line-height: 1.2;
    margin-bottom: 0.35em;
    color: var(--muted);
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  .label {
    color: var(--ink);
    opacity: 0.78;
    font-weight: 450;
  }
  .aside { font-variant-numeric: tabular-nums; }
  .body {
    display: flex;
    flex-direction: column;
    align-items: inherit;
  }
  .beside .body {
    flex-direction: row;
    align-items: center;
    gap: 0.5em;
  }
  .date {
    font-size: var(--date);
    color: var(--muted);
    margin-top: 0.45em;
    letter-spacing: 0.02em;
    line-height: 1.2;
    white-space: nowrap;
  }
  .beside .date { margin-top: 0; }
  .sky {
    width: 1em;
    height: 1em;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .sky.day { color: color-mix(in srgb, #f2b630 75%, var(--ink)); }
  .sky.day circle { fill: currentColor; }
  .sky.night path { fill: currentColor; }
</style>
