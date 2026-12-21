<!--
  The orbit face: a small solar system that tells the time. The hour planet
  circles the sun on the inner orbit, the minute planet on the outer, and the
  seconds are a moon going round the minute planet. Each orbit carries a trail
  of the time gone since twelve, so it reads like hands on a dial. Planets are
  lit from the sun's side; the hour planet wears a ring.
-->
<script lang="ts">
  import { useTicker } from '../../lib/ticker.svelte';
  import { reducedMotion } from '../../lib/motion';
  import type { FaceProps } from './faces';
  const ticker = useTicker();

  let { t, p, seconds }: FaceProps = $props();

  const id = `orbit${Math.random().toString(36).slice(2, 7)}`;
  const frames = $derived(seconds && p.motion !== 'tick' && !reducedMotion());
  $effect(() => {
    if (frames) return ticker.sweep();
  });

  const HOUR_R = 50, MIN_R = 82, MOON_R = 14;
  const msInMinute = $derived(frames ? ticker.frame % 60000 : t.s * 1000);
  const secDeg = $derived((msInMinute / 60000) * 360);
  const minFrac = $derived((t.mi + t.s / 60) / 60);
  const hourFrac = $derived(((t.h % 12) + t.mi / 60) / 12);
  const minDeg = $derived(minFrac * 360);
  const hourDeg = $derived(hourFrac * 360);

  const hourColor = $derived(p.hourColor ?? 'color-mix(in srgb, #e9c88f 55%, var(--ink))');
  const minuteColor = $derived(p.minuteColor ?? 'color-mix(in srgb, #6fa8ff 60%, var(--accent))');
  const secondColor = $derived(p.secondColor ?? 'var(--ink)');
  const C = (r: number) => 2 * Math.PI * r;
  const ticks = Array.from({ length: 12 }, (_, i) => i);
  const at = (i: number, r: number) => {
    const a = (i / 12) * 2 * Math.PI;
    return { x: +(Math.sin(a) * r).toFixed(2), y: +(-Math.cos(a) * r).toFixed(2) };
  };
  const label = $derived(`${t.h}:${String(t.mi).padStart(2, '0')}`);
</script>

<svg class="orbit" viewBox="-100 -100 200 200" role="img" aria-label="Orbit clock, {label}">
  <defs>
    <radialGradient id="{id}-sun">
      <stop offset="0" stop-color="#fff6dc" />
      <stop offset="0.35" style:stop-color="color-mix(in srgb, #ffc24d 85%, var(--accent))" />
      <stop offset="1" style:stop-color="color-mix(in srgb, #ff8a1f 80%, var(--accent))" />
    </radialGradient>
    <radialGradient id="{id}-glow">
      <stop offset="0.2" style:stop-color="color-mix(in srgb, #ffb347 70%, var(--accent))" stop-opacity="0.55" />
      <stop offset="1" style:stop-color="color-mix(in srgb, #ffb347 70%, var(--accent))" stop-opacity="0" />
    </radialGradient>
    <!-- In each planet's own frame the sun is straight down: the far side, at the top, is in shadow. -->
    <linearGradient id="{id}-night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.1" stop-color="#000" stop-opacity="0.72" />
      <stop offset="0.62" stop-color="#000" stop-opacity="0" />
    </linearGradient>
  </defs>

  <circle class="glow" r="36" fill="url(#{id}-glow)" />
  <circle class="sun" r="12.5" fill="url(#{id}-sun)" />

  <circle class="path" r={HOUR_R} />
  <circle class="path" r={MIN_R} />
  <circle class="trail" r={HOUR_R} stroke={hourColor} stroke-dasharray="{hourFrac * C(HOUR_R)} {C(HOUR_R)}" />
  <circle class="trail" r={MIN_R} stroke={minuteColor} stroke-dasharray="{minFrac * C(MIN_R)} {C(MIN_R)}" />

  {#each ticks as i}
    {const o = $derived(at(i, MIN_R))}
    {#if i === 0}
      <path class="north" d="M0,{-MIN_R - 4.6}L1.1,{-MIN_R - 1.1}L4.6,{-MIN_R}L1.1,{-MIN_R + 1.1}L0,{-MIN_R + 4.6}L-1.1,{-MIN_R + 1.1}L-4.6,{-MIN_R}L-1.1,{-MIN_R - 1.1}Z" />
    {:else}
      <circle class="tick" cx={o.x} cy={o.y} r={i % 3 === 0 ? 1.5 : 0.95} />
    {/if}
  {/each}
  {#if p.numerals}
    {#each ticks as i}
      {const o = $derived(at(i, 93))}
      <text x={o.x} y={o.y} dy="0.36em">{i || 12}</text>
    {/each}
  {/if}

  <!-- The hour planet, ringed. The ring keeps level while the planet goes round. -->
  <g style:transform="rotate({hourDeg}deg)">
    <g transform="translate(0 {-HOUR_R})">
      <g style:transform="rotate({-hourDeg}deg)">
        <path class="ring" d="M-15.5,0A15.5,4.4 0 0 1 15.5,0" stroke={hourColor} />
      </g>
      <circle r="8.6" fill={hourColor} />
      <circle r="8.6" fill="url(#{id}-night)" />
      <g style:transform="rotate({-hourDeg}deg)">
        <path class="ring front" d="M-15.5,0A15.5,4.4 0 0 0 15.5,0" stroke={hourColor} />
      </g>
    </g>
  </g>

  <!-- The minute planet, and the seconds as its moon. -->
  <g style:transform="rotate({minDeg}deg)">
    <g transform="translate(0 {-MIN_R})">
      {#if seconds}<circle class="moonpath" r={MOON_R} />{/if}
      <circle r="6.4" fill={minuteColor} />
      <circle r="6.4" fill="url(#{id}-night)" />
      {#if seconds}
        <g style:transform="rotate({secDeg - minDeg}deg)">
          <circle class="moon" cy={-MOON_R} r="2.5" fill={secondColor} />
        </g>
      {/if}
    </g>
  </g>
</svg>

<style>
  .orbit {
    display: block;
    width: 3em;
    height: 3em;
    overflow: visible;
  }
  :global(.edge) .orbit { width: 4em; height: 4em; }
  .path { fill: none; stroke: var(--muted); stroke-width: 0.7; opacity: 0.45; }
  .trail { fill: none; stroke-width: 2.4; stroke-linecap: round; opacity: 0.42; rotate: -90deg; }
  .tick { fill: var(--muted); }
  .north { fill: var(--ink); }
  .ring { fill: none; stroke-width: 1.6; opacity: 0.8; }
  .moonpath { fill: none; stroke: var(--muted); stroke-width: 0.5; opacity: 0.5; }
  text {
    fill: var(--muted);
    font-size: 8.5px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: lining-nums;
  }
</style>
