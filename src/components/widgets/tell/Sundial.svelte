<!--
  Sundial: a garden dial seen from above, where the clock is. The gnomon
  rises toward the pole and its shadow falls where the real sun puts it. The
  hour lines are a real dial's (sun time), or set for this place and today so
  the shadow reads clock time. The sunlit side of the dial is warmed gold; at night
  a dashed line shows where the sun's shadow would fall, and the moon, when it
  is up, casts a pale one of its own.
-->
<script lang="ts">
  import { useTicker } from '../../../lib/ticker.svelte';
  import { spotOf, zoneOffset } from '../../../lib/spot';
  import { dialLat, lineAngle, moonHour, setAngle, shadow, sunHour, sunTime, sunTimeAngle } from '../../../lib/tell-sun';
  import { polar } from '../../../lib/tell-shape';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  const ticker = useTicker();

  let props: FaceProps = $props();
  const { t, p, h12, place } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();

  const D = 52, LEN = 38;
  const spot = $derived(spotOf(place, p.zone, zoneOffset(t, ticker.now)));
  const clockLines = $derived(p.solar !== 'sun');

  // The hour lines and ten-minute ticks, worked out again only when the day, the place or the kind changes.
  const start = $derived(ticker.now - ((t.h * 60 + t.mi) * 60 + t.s) * 1000);
  const key = $derived(`${t.y}-${t.mo}-${t.d}|${spot.lat}|${spot.lon}|${clockLines}`);
  let cache = { key: '', lines: [] as number[] };
  const lines = $derived.by(() => {
    if (cache.key === key) return cache.lines;
    // 144 ten-minute steps of the day: the angle of each on the dial.
    const at = (k: number) => {
      const H = clockLines ? sunHour(start + k * 600_000, spot.lon).H : sunTimeAngle(k / 6);
      return lineAngle(H, spot.lat);
    };
    cache = { key, lines: Array.from({ length: 144 }, (_, k) => at(k)) };
    return cache.lines;
  });

  const sun = $derived(sunHour(ticker.now, spot.lon));
  const sunShadow = $derived(shadow(sun.H, sun.dec, spot.lat, LEN));
  const moon = $derived(sunShadow ? null : moonHour(ticker.now, spot.lon));
  const moonShadow = $derived(moon ? shadow(moon.H, moon.dec, spot.lat, LEN) : null);
  const sunLine = $derived(lineAngle(sun.H, spot.lat));
  // Seen from above, the gnomon is a blade up the noon line as far as its upright edge.
  const foot = $derived(LEN * Math.cos((dialLat(spot.lat) * Math.PI) / 180));

  // The sunlit side, from the sunrise line round through noon to the sunset line, warmed gold.
  const day = $derived.by(() => {
    const H0 = setAngle(sun.dec, spot.lat);
    if (H0 <= 0) return '';
    if (H0 >= 180) return `M0 ${-D}A${D} ${D} 0 1 1 0 ${D}A${D} ${D} 0 1 1 0 ${-D}Z`;
    const a = (lineAngle(H0, spot.lat) + 360) % 360, b = (lineAngle(-H0, spot.lat) + 360) % 360;
    // The night is the arc between them through the bottom; the day the rest.
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const p1 = polar(D, hi), p2 = polar(D, lo + 360);
    const span = lo + 360 - hi;
    return `M0 0L${p1.x} ${p1.y}A${D} ${D} 0 ${span > 180 ? 1 : 0} 1 ${p2.x} ${p2.y}Z`;
  });

  /**
   * The shadow, as the edge that tells the time: a narrow wedge from the root
   * down the hour line as far as the gnomon's tip falls (past the rim when the
   * sun is low). A gnomon's full shadow widens toward its foot as the sun sinks,
   * which is truer but harder to read.
   */
  const wedge = (s: { tip: { x: number; y: number }; foot: { x: number; y: number } }) => {
    const d = Math.hypot(s.tip.x, s.tip.y) || 1;
    const ux = s.tip.x / d, uy = s.tip.y / d;
    const L = Math.min(Math.max(d, s.foot.y + 6), D * 1.3), w = 2.1;
    const a = { x: L * ux - w * uy, y: -(L * uy + w * ux) }, b = { x: L * ux + w * uy, y: -(L * uy - w * ux) };
    return `M${(-0.9 * uy).toFixed(2)} ${(-0.9 * ux).toFixed(2)}L${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}L${(0.9 * uy).toFixed(2)} ${(0.9 * ux).toFixed(2)}Z`;
  };
  const ray = (deg: number, r0: number, r1: number) => {
    const a = polar(r0, deg), b = polar(r1, deg);
    return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  };
  const hourPaths = $derived(lines.filter((_, k) => k % 6 === 0).map((a) => ray(a, 6, D - 9)).join(''));
  const tickPaths = $derived(lines.map((a, k) => (k % 6 === 0 ? '' : ray(a, D - (k % 3 === 0 ? 9 : 6.5), D - 4.5))).join(''));
  const label = (h: number) => (h12 ? String(h % 12 || 12) : String(h));

  // How far sun time is from the clock's, in minutes.
  const behind = $derived.by(() => {
    const clock = t.h * 60 + t.mi + t.s / 60;
    return Math.round(((((sunTime(sun.H) * 60 - clock) % 1440) + 2160) % 1440) - 720);
  });
  const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
  const caption = $derived(
    !sunShadow
      ? moonShadow ? 'the sun is down: its line is dashed · moonlight' : 'the sun is down: its line is dashed'
      : clockLines
        ? 'lines set to clock time here today'
        : behind === 0 ? 'sun time, the same as the clock' : `sun time, ${span(Math.abs(behind))} ${behind < 0 ? 'behind' : 'ahead of'} the clock`,
  );
</script>

<Reading {...props}>
  <svg class="sundial" viewBox="{-D - 2} {-D - 2} {2 * D + 4} {2 * D + (marks ? 16 : 4)}">
    <clipPath id="{id}-plate"><circle r={D} /></clipPath>
    <circle class="plate" r={D} />
    <g clip-path="url(#{id}-plate)">
      {#if day}<path class="day" d={day} />{/if}
      <path class="hours" d={hourPaths} />
      <path class="ticks" d={tickPaths} />
      {#if moonShadow}<path class="moon" d={wedge(moonShadow)} />{/if}
      {#if sunShadow}
        <path class="shadow" d={wedge(sunShadow)} />
      {:else}
        <path class="sunline" d={ray(sunLine, 4, D - 2)} />
      {/if}
    </g>
    <circle class="rim" r={D} />
    <rect class="gnomon" x="-1.1" y={-foot} width="2.2" height={foot} rx="0.6" />
    <circle class="root" r="2.2" />
    {#if marks}
      {#each Array.from({ length: 24 }, (_, h) => h) as h (h)}
        {const at = $derived(polar(D - 5.2, lines[h * 6]))}
        <text class="hour" x={at.x} y={at.y + 1.6}>{label(h)}</text>
      {/each}
      <text class="caption" x="0" y={D + 10}>{caption}</text>
    {/if}
  </svg>
</Reading>

<style>
  .sundial { display: block; width: 3.6em; height: auto; overflow: visible; }
  .plate { fill: var(--ink); opacity: 0.15; }
  .rim { fill: none; stroke: var(--muted); stroke-width: 0.6; }
  .day { fill: #f2c25a; opacity: 0.3; }
  .hours { fill: none; stroke: var(--muted); stroke-width: 0.55; }
  .ticks { fill: none; stroke: var(--muted); stroke-width: 0.35; opacity: 0.8; }
  .shadow { fill: #000; opacity: 0.62; }
  .moon { fill: #000; opacity: 0.3; }
  .sunline { fill: none; stroke: var(--accent); stroke-width: 1; stroke-dasharray: 2.4 2; opacity: 0.85; }
  .gnomon { fill: var(--ink); }
  .root { fill: var(--accent); }
  text {
    fill: var(--muted);
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .hour { font-size: 4.4px; fill: var(--ink); }
  .caption { font-size: 4.2px; }
</style>
