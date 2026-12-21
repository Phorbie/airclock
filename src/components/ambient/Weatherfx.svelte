<!--
  The weather, drawn: rain, snow, fog, clouds, lightning, and stars with the
  moon at night, behind the widgets and over any background. It follows the
  live forecast or holds one mood. Rain, snow and stars share one canvas at
  CSS-pixel resolution, at 20 frames a second for rain, 15 for snow and 4 for
  stars alone; clouds
  and fog are slow CSS layers the compositor moves for free. Still in low
  power, with reduced motion and in previews; paused while hidden or asleep.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { feedFor } from '../../lib/weather.svelte';
  import { moodOf, particles, type Mood } from '../../lib/ambience';
  import { moonPath, moonPhase } from '../../lib/moon';
  import { homeCoords } from '../../lib/home';
  import { slowly } from '../../lib/slowly';
  import type { Design, Location } from '../../lib/schema';

  let { design, still }: { design: Design; still: boolean } = $props();

  const preview = getContext<boolean>('ac:preview');
  const shown = getContext<(() => number) | undefined>('ac:scale') ?? (() => 1);
  const setting = $derived(design.theme.weather);
  const weather = $derived(design.widgets.find((w) => w.type === 'weather'));
  const feed = $derived(
    setting === 'live' && !preview
      ? feedFor((weather?.props.place as Location) ?? 'auto', (weather?.props.units as 'auto' | 'c' | 'f') ?? 'auto')
      : null,
  );
  $effect(() => feed?.use());
  // A preview of "live" shows light rain, so the choice reads as weather.
  const reading = $derived(preview ? { code: 61, isDay: true } : (feed?.reading ?? null));
  const mood = $derived<Mood | null>(moodOf(setting, reading));
  const south = $derived((homeCoords(design)?.lat ?? 1) < 0);
  const moon = $derived(mood && mood.stars > 0 ? moonPhase(Date.now()) : null);

  let root = $state<HTMLDivElement>();
  let canvas = $state<HTMLCanvasElement>();
  let flash = $state(false);

  // A fixed sequence, so the same screen draws the same sky each time.
  function rng(seed: number) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }

  $effect(() => {
    const m = mood;
    const cv = canvas;
    const el = root;
    if (!m || !cv || !el || !(m.rain || m.snow || m.stars)) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let ink = '255,255,255';
    type Drop = { x: number; y: number; z: number; p: number };
    // Three depths each, so a frame sets a style three times, not once a drop.
    let rain: Drop[][] = [];
    let snow: Drop[][] = [];
    let stars: Drop[][] = [];
    // Rain and snow are soft enough to draw at half size; stars stay sharp. A
    // preview, shown far smaller than it is laid out, gets no more pixels than it shows.
    const k = Math.min(m.rain || m.snow ? 0.5 : 1, shown() * (devicePixelRatio || 1));

    const readInk = () => {
      const c = getComputedStyle(el).color.match(/[\d.]+/g);
      if (c) ink = c.slice(0, 3).join(',');
    };
    const seed = () => {
      w = Math.max(1, el.clientWidth);
      h = Math.max(1, el.clientHeight);
      cv.width = Math.ceil(w * k);
      cv.height = Math.ceil(h * k);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      const r = rng(7);
      const make = (n: number, top = 1) => {
        const out: Drop[][] = [[], [], []];
        for (let i = 0; i < n; i++) {
          const z = r();
          out[Math.min(2, Math.floor(z * 3))].push({ x: r() * w, y: r() * h * top, z: 0.35 + z * 0.65, p: r() * 6.283 });
        }
        return out;
      };
      rain = make(particles(m.rain, w, h, 380));
      snow = make(particles(m.snow, w, h, 180));
      stars = make(particles(m.stars, w, h, 150), 0.72);
      readInk();
    };

    let last = performance.now();
    let inkAt = last;
    const draw = (now: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      const lean = m.lean;
      stars.forEach((layer, i) => {
        const d = [1, 1.5, 2][i];
        ctx.fillStyle = `rgba(${ink},${(0.35 + 0.25 * i) * m.stars})`;
        for (const s of layer) {
          // A few twinkle: drawn again, brighter, now and then.
          ctx.fillRect(s.x, s.y, d, d);
          if (s.p < 1 && Math.sin(now / 900 + s.p * 7) > 0.4) ctx.fillRect(s.x - 0.5, s.y - 0.5, d + 1, d + 1);
        }
      });
      ctx.lineCap = 'round';
      rain.forEach((layer, i) => {
        if (!layer.length) return;
        ctx.strokeStyle = `rgba(${ink},${0.16 + 0.12 * i})`;
        ctx.lineWidth = [1.3, 1.6, 2][i];
        ctx.beginPath();
        for (const d of layer) {
          const v = (700 + 900 * d.z) * (0.75 + 0.25 * m.rain);
          d.y += v * dt;
          d.x += v * dt * lean * 0.3;
          if (d.y > h + 30) {
            d.y = -30 - d.p * 20;
            d.x = (d.x - lean * 0.3 * h + w * 2) % w;
          }
          if (d.x < -20) d.x += w + 40;
          else if (d.x > w + 20) d.x -= w + 40;
          const len = (8 + 16 * d.z) * (0.6 + 0.4 * m.rain);
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - len * lean * 0.3, d.y - len);
        }
        ctx.stroke();
      });
      snow.forEach((layer, i) => {
        if (!layer.length) return;
        ctx.fillStyle = `rgba(${ink},${0.25 + 0.17 * i})`;
        ctx.beginPath();
        for (const f of layer) {
          const v = 25 + 55 * f.z;
          f.y += v * dt;
          f.x += (Math.sin(now / 1400 + f.p) * 18 * f.z + lean * 40) * dt;
          if (f.y > h + 6) {
            f.y = -6;
            f.x = (f.x + w * 0.37) % w;
          }
          if (f.x < -6) f.x += w + 12;
          else if (f.x > w + 6) f.x -= w + 12;
          const r = 0.8 + 2.2 * f.z;
          ctx.moveTo(f.x + r, f.y);
          ctx.arc(f.x, f.y, r, 0, 6.283);
        }
        ctx.fill();
      });
    };

    seed();
    // Spread the first frame's rain and snow over the whole screen.
    draw(last, 0);
    if (still) return;
    const ro = new ResizeObserver(() => {
      seed();
      draw(performance.now(), 0);
    });
    ro.observe(el);
    const fps = m.rain ? 20 : m.snow ? 15 : 4;
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / fps - 2 || document.documentElement.dataset.sleep) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (now - inkAt > 2000) {
        inkAt = now;
        readInk();
      }
      draw(now, dt);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });

  // Clouds and fog drift at 8 frames a second.
  $effect(() => {
    if (root && !still) return slowly(root);
  });

  // Lightning: two quick flashes, then at least eight seconds of dark.
  $effect(() => {
    if (!mood?.storm || still) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        if (!document.hidden && !document.documentElement.dataset.sleep) {
          flash = true;
          setTimeout(() => (flash = false), 600);
        }
        next();
      }, 8000 + Math.random() * 14000);
    };
    next();
    return () => clearTimeout(t);
  });

  const CLOUDS = [
    { y: 6, s: 1.2, d: 210, o: 0 },
    { y: 22, s: 0.8, d: 160, o: -70 },
    { y: 2, s: 1.5, d: 260, o: -150 },
    { y: 34, s: 0.7, d: 140, o: -30 },
    { y: 14, s: 1, d: 190, o: -110 },
    { y: 28, s: 1.3, d: 230, o: -190 },
  ];
</script>

{#if mood}
  <div class={['wx', { still }]} bind:this={root} aria-hidden="true">
    {#if mood.clouds}
      <div class="tint" style:opacity={mood.clouds * 0.45 + mood.rain * 0.15}></div>
      {#each CLOUDS.slice(0, Math.round(mood.clouds * 6)) as c, i (i)}
        <div
          class="cloud"
          style:top="{c.y}%"
          style:--s={c.s}
          style:animation-duration="{c.d / (1 + Math.abs(mood.lean))}s"
          style:animation-delay="{c.o}s"
          style:animation-direction={mood.lean < 0 ? 'reverse' : 'normal'}
        ></div>
      {/each}
    {/if}
    {#if mood.fog}
      <div class="haze" style:opacity={mood.fog * 0.55}></div>
      <div class="bank a" style:opacity={mood.fog}></div>
      <div class="bank b" style:opacity={mood.fog * 0.8}></div>
    {/if}
    {#if moon}
      <svg class="moon" viewBox="-12 -12 24 24" style:opacity={mood.stars}>
        <circle r="10" class="dark" />
        <path class="lit" d={moonPath(moon.cycle, 10)} transform={south ? 'scale(-1 1)' : undefined} />
      </svg>
    {/if}
    {#if mood.rain || mood.snow || mood.stars}<canvas bind:this={canvas}></canvas>{/if}
    {#if flash}<div class="flash"></div>{/if}
  </div>
{/if}

<style>
  .wx {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    color: var(--ink);
    --haze: color-mix(in srgb, var(--ink) 26%, var(--paper));
  }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .tint { position: absolute; inset: 0; background: var(--haze); }
  .cloud {
    position: absolute;
    left: 0;
    width: calc(34% * var(--s));
    height: 0;
    padding-bottom: calc(34% / 3.2 * var(--s)); /* a 3.2:1 box: padding follows the width */
    background:
      radial-gradient(closest-side, var(--haze), transparent) 10% 70% / 46% 70% no-repeat,
      radial-gradient(closest-side, var(--haze), transparent) 42% 30% / 50% 95% no-repeat,
      radial-gradient(closest-side, var(--haze), transparent) 78% 60% / 48% 80% no-repeat;
    animation: drift linear infinite;
    will-change: transform;
  }
  @keyframes drift {
    from { transform: translateX(-110%); }
    to { transform: translateX(calc(100cqw + 10%)); }
  }
  .haze { position: absolute; inset: 0; background: var(--haze); }
  .bank {
    position: absolute;
    left: -50%;
    width: 200%;
    height: 45%;
    background: radial-gradient(closest-side, var(--haze), transparent);
    animation: sway 90s ease-in-out infinite alternate;
    will-change: transform;
  }
  .bank.a { top: 45%; }
  .bank.b { top: 15%; animation-duration: 130s; animation-delay: -40s; }
  @keyframes sway {
    from { transform: translateX(-12%); }
    to { transform: translateX(12%); }
  }
  .moon {
    position: absolute;
    right: 18%;
    top: 16%;
    width: max(28px, 5.5cqmin);
    filter: drop-shadow(0 0 1.2cqmin color-mix(in srgb, var(--ink) 30%, transparent));
  }
  .moon .dark { fill: color-mix(in srgb, var(--ink) 9%, var(--paper)); }
  .moon .lit { fill: color-mix(in srgb, var(--ink) 85%, #f4e9c8); }
  .flash {
    position: absolute;
    inset: 0;
    background: #fff;
    opacity: 0;
    animation: flash 600ms linear;
  }
  @keyframes flash {
    0% { opacity: 0; }
    8% { opacity: 0.28; }
    20% { opacity: 0.02; }
    32% { opacity: 0.18; }
    100% { opacity: 0; }
  }
  .still .cloud, .still .bank { animation-play-state: paused; }
  .still .cloud { animation-delay: calc(var(--s) * -60s); }
</style>
