<!--
  Sunlit wall: the whole screen is a wall, and a patch of sunlight from a
  window behind you falls on it where the real sun puts it. You face away
  from the equator, so morning light lands on the west side and crosses the
  wall through the day; the higher the sun, the lower the patch. Low sun is
  long, amber and leans with the light; at night the moon, when it is up,
  lays a faint patch of its own. A branch outside sways in the light.

  The marks draw today's path of the window's cross on the wall, with the
  hours along it: where the cross stands on the line reads the time. In the
  clock's own place a small caption says where the light comes from.

  The patch moves once a minute and glides between; the branch sways by CSS.
  Previews, low power and reduced motion hold both still.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { useTicker } from '../../../lib/ticker.svelte';
  import { reducedMotion } from '../../../lib/motion';
  import { compass, horizon, moonAt, moonLit, sunAt } from '../../../lib/astro';
  import { spotOf, zoneOffset } from '../../../lib/spot';
  import { patchOf } from '../../../lib/tell-physics';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  import { bleed } from './bleed';

  let props: FaceProps = $props();
  const { t, p, h12, lowPower, place } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();
  const ticker = useTicker();
  const preview = getContext<boolean>('ac:preview') ?? false;
  const still = $derived(preview || lowPower || reducedMotion());

  const spot = $derived(spotOf(place, p.zone, zoneOffset(t, ticker.now)));
  const sun = $derived(horizon(sunAt(ticker.now), ticker.now, spot.lat, spot.lon));
  const moon = $derived(horizon(moonAt(ticker.now), ticker.now, spot.lat, spot.lon));
  const lit = $derived(moonLit(ticker.now));
  const day = $derived(patchOf(sun.alt, sun.az, spot.lat));
  // Moonlight only once the sun's glow has gone.
  const night = $derived.by(() => {
    if (sun.alt > -4 || moon.alt < 2) return null;
    const m = patchOf(moon.alt, moon.az, spot.lat);
    return { ...m, light: Math.min(1, moon.alt / 10) * (0.25 + 0.75 * lit), warm: 0 };
  });
  const light = $derived(day.light > 0.01 ? day : night);

  // The wall's size, in CSS pixels, so the light keeps its shape on any screen.
  let W = $state(1600), H = $state(900);
  // The light glides from minute to minute, but jumps when the wall is first measured or resized.
  let resizing = $state(true);
  const base = $derived(Math.min(W, H));
  const win = $derived({ w: base * 0.34, h: base * 0.46, bar: base * 0.016 });

  // Today's path of the patch's middle, every ten minutes the sun is up, with the hours along it.
  const start = $derived(ticker.now - ((t.h * 60 + t.mi) * 60 + t.s) * 1000);
  const key = $derived(`${t.y}-${t.mo}-${t.d}|${spot.lat}|${spot.lon}`);
  let cache = { key: '', path: [] as { x: number; y: number; up: boolean; hour: number | null }[] };
  const path = $derived.by(() => {
    if (cache.key === key) return cache.path;
    const out = Array.from({ length: 145 }, (_, k) => {
      const at = start + k * 600_000;
      const s = horizon(sunAt(at), at, spot.lat, spot.lon);
      const q = patchOf(s.alt, s.az, spot.lat);
      return { x: q.x, y: q.y, up: q.light > 0.15, hour: k % 6 === 0 ? (k / 6) % 24 : null };
    });
    cache = { key, path: out };
    return out;
  });
  /** The path as lines, broken where the sun is down. */
  const lines = $derived.by(() => {
    const out: string[] = [];
    let d = '';
    for (const q of path) {
      if (!q.up) {
        if (d) out.push(d);
        d = '';
        continue;
      }
      d += `${d ? 'L' : 'M'}${(q.x * W).toFixed(1)} ${(q.y * H).toFixed(1)}`;
    }
    if (d) out.push(d);
    return out;
  });
  const hourName = (h: number) => (h12 ? String(h % 12 || 12) : String(h));

  /** The light's color: warm white high up, deep amber at the horizon, cool for the moon. */
  const color = $derived.by(() => {
    if (light === night) return '#d4e0ff';
    const k = day.warm;
    const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
    return `rgb(${mix(255, 255)}, ${mix(244, 164)}, ${mix(214, 84)})`;
  });
  const caption = $derived(
    day.light > 0.01
      ? `sunlight from the ${compass(sun.az)}, ${Math.round(sun.alt)}° up`
      : night
        ? `moonlight from the ${compass(moon.az)}, ${Math.round(moon.alt)}° up`
        : 'the sun is down',
  );
  // How dim the room is: a little by day, more at dusk, most at night.
  const dim = $derived(sun.alt > 8 ? 0.1 : sun.alt > -6 ? 0.1 + ((8 - sun.alt) / 14) * 0.3 : 0.42);

  function size(node: HTMLElement) {
    let raf = 0;
    const ro = new ResizeObserver(() => {
      const r = node.getBoundingClientRect();
      if (!r.width) return;
      resizing = true;
      [W, H] = [r.width, r.height];
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => (resizing = false))));
    });
    ro.observe(node);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }
</script>

<Reading {...props}>
  <span class="spot"><span class={['caption', { hidden: !marks }]}>{caption}</span></span>
  <span class="home">
    <span class="bleed wall" {@attach bleed('wall')} {@attach size}>
      <svg viewBox="0 0 {W} {H}" width={W} height={H} aria-hidden="true">
        <defs>
          <filter id="{id}-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={base * (light === night ? 0.006 : 0.009 + 0.01 * (day.warm ?? 0))} />
          </filter>
          <radialGradient id="{id}-room" cx="0.5" cy="0.42" r="0.75">
            <stop offset="0.55" stop-color="#000" stop-opacity="0" />
            <stop offset="1" stop-color="#000" stop-opacity="0.32" />
          </radialGradient>
          <clipPath id="{id}-panes">
            {#each [0, 1] as i}{#each [0, 1] as j}
              <rect x={-win.w / 2 + i * (win.w / 2 + win.bar / 2)} y={-win.h / 2 + j * (win.h / 2 + win.bar / 2)} width={win.w / 2 - win.bar / 2} height={win.h / 2 - win.bar / 2} />
            {/each}{/each}
          </clipPath>
        </defs>

        <rect class="dim" width={W} height={H} style:fill-opacity={dim} />
        <rect width={W} height={H} fill="url(#{id}-room)" />
        <!-- A skirting board along the foot of the wall. -->
        <rect class="skirting" y={H * 0.94} width={W} height={H * 0.06} />
        <line class="skirting-top" x1="0" x2={W} y1={H * 0.94} y2={H * 0.94} />

        {#if marks}
          {#each lines as d}<path class="path" d={d} />{/each}
          {#each path.filter((q) => q.up && q.hour !== null) as q}
            <circle class="hour" cx={q.x * W} cy={q.y * H} r={base * 0.0045} />
            <text class="hour-name" x={q.x * W} y={q.y * H - base * 0.018} text-anchor="middle" style:font-size="{base * 0.026}px">{hourName(q.hour!)}</text>
          {/each}
        {/if}

        {#if light && light.light > 0.01}
          <g class={['light', { glide: !still && !resizing }]} style:transform="translate({light.x * W}px, {light.y * H}px) skewX({-light.skew}deg)">
            <g filter="url(#{id}-soft)" style:opacity={light.light * (light === night ? 0.5 : 0.82)}>
              <g clip-path="url(#{id}-panes)">
                <rect x={-win.w / 2} y={-win.h / 2} width={win.w} height={win.h} fill={color} />
                {#if light !== night}
                  <!-- A branch outside, swaying. -->
                  <g transform="translate({win.w * 0.62} {-win.h * 0.62})"><g class={['branch', { sway: !still }]}>
                    <path class="leafy" d="M0 0 C{-win.w * 0.2} {win.h * 0.2} {-win.w * 0.36} {win.h * 0.3} {-win.w * 0.62} {win.h * 0.36}" />
                    {#each [0.18, 0.3, 0.42, 0.54, 0.66, 0.8] as k, n}
                      <ellipse class="leaf" cx={-win.w * 0.62 * k} cy={win.h * (0.1 + 0.36 * k) + (n % 2 ? -1 : 1) * win.h * 0.05} rx={win.w * 0.06} ry={win.w * 0.025} transform="rotate({n % 2 ? -32 : 28} {-win.w * 0.62 * k} {win.h * (0.1 + 0.36 * k) + (n % 2 ? -1 : 1) * win.h * 0.05})" />
                    {/each}
                  </g></g>
                {/if}
              </g>
            </g>
          </g>
        {/if}
      </svg>
    </span>
  </span>
</Reading>

<style>
  /* In its slot, a line saying where the light comes from, at the size of the
     stage's edge text (the date's), whatever the slot: the picture is the wall. */
  .spot { display: block; width: 3.2em; text-align: center; }
  .caption {
    font-size: 0.12em;
    font-size: var(--edge, 0.12em);
    line-height: 1.3;
    color: var(--muted);
    white-space: nowrap;
  }
  .caption.hidden { visibility: hidden; }
  .home { display: none; }
  .bleed {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  .bleed svg { position: absolute; inset: 0; display: block; }
  .dim { fill: #000; }
  .skirting { fill: #000; fill-opacity: 0.07; }
  .skirting-top { stroke: var(--ink); stroke-opacity: 0.12; stroke-width: 1; }
  .path { fill: none; stroke: var(--ink); stroke-opacity: 0.22; stroke-width: 1.2; stroke-dasharray: 2 5; stroke-linecap: round; }
  .hour { fill: var(--ink); fill-opacity: 0.35; }
  .hour-name { fill: var(--ink); fill-opacity: 0.4; font-family: var(--font); font-variant-numeric: tabular-nums; }
  /* The light glides to where the next minute puts it. */
  .light.glide { transition: transform 60s linear; }
  .leafy { fill: none; stroke: #000; stroke-opacity: 0.22; stroke-width: 3; }
  .leaf { fill: #000; fill-opacity: 0.2; }
  .branch.sway { animation: wall-sway 7s ease-in-out infinite alternate; }
  @keyframes wall-sway { from { transform: rotate(-2.5deg); } to { transform: rotate(2deg); } }
  :global(.stage[data-bleed] > .backdrop), :global(.stage[data-bleed] > .wx) { display: none; }
</style>
