<!--
  The photo frame: one picture, or a slideshow of picture links and photos
  kept on this device. Each picture fades in over the last and slowly zooms
  toward a corner; a soft shade sits behind the time. Which picture shows is
  set by the clock, so two screens with the same design show the same one.
  Still in previews, low power and with reduced motion.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { ThemeSettings } from '../../lib/schema';
  import { slowly } from '../../lib/slowly';

  let { theme, still }: { theme: ThemeSettings; still: boolean } = $props();

  const EVERY: Record<string, number> = { '20s': 20e3, '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3 };
  const FADE = 2000;

  // Pictures from the web or this site only.
  const links = $derived(theme.image.split(/\s+/).filter((u) => /^(https?:\/\/|\/)/i.test(u)));

  let local = $state<string[]>([]);
  $effect(() => {
    if (!theme.photos) return;
    // One address per photo for as long as it is kept, so the one showing stays put.
    const urls = new Map<string, string>();
    let on = true;
    const load = async () => {
      const { list } = await import('../../lib/photos');
      const all = await list();
      if (!on) return;
      const kept = new Set(all.map((p) => p.id));
      for (const [id, u] of urls) if (!kept.has(id)) (URL.revokeObjectURL(u), urls.delete(id));
      for (const p of all) if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob));
      local = all.map((p) => urls.get(p.id)!);
    };
    load();
    addEventListener('ac:photos', load);
    return () => {
      on = false;
      removeEventListener('ac:photos', load);
      urls.forEach((u) => URL.revokeObjectURL(u));
      local = [];
    };
  });

  const all = $derived([...links, ...local]);
  const every = $derived(EVERY[theme.every] ?? 60e3);
  let now = $state(Date.now());
  $effect(() => {
    if (still || all.length < 2) return;
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
  const turn = $derived(Math.floor(now / every));
  const src = $derived(all.length ? all[turn % all.length] : '');

  type Slide = { id: number; src: string; turn: number };
  let slides = $state<Slide[]>([]);
  let count = 0;
  // The next picture fades in once it has loaded; the one under it goes when it has.
  $effect(() => {
    const next = src;
    const t = turn;
    if (!next) return void (slides = []);
    if (untrack(() => slides.at(-1)?.src) === next) return;
    let gone = false;
    let drop: ReturnType<typeof setTimeout>;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = next;
    img.decode().then(
      () => {
        if (gone) return;
        const id = ++count;
        slides = [...untrack(() => slides).slice(-1), { id, src: next, turn: t }];
        drop = setTimeout(() => (slides = slides.filter((s) => s.id >= id)), FADE + 200);
      },
      () => {},
    );
    return () => {
      gone = true;
      clearTimeout(drop);
    };
  });

  let el: HTMLDivElement;
  $effect(() => {
    if (!still && theme.drift) return slowly(el);
  });

  // Each picture zooms toward its own corner.
  const ORIGINS = ['20% 30%', '80% 25%', '70% 80%', '25% 75%', '50% 40%'];
</script>

<div class={['frame', { still, drift: theme.drift }]} bind:this={el} style:--dur="{(every + FADE) / 1000}s" style:--s0={theme.blur ? 1.1 : 1.02}>
  {#each slides as s (s.id)}
    <img
      class="slide"
      src={s.src}
      alt=""
      referrerpolicy="no-referrer"
      decoding="async"
      style:transform-origin={ORIGINS[s.turn % ORIGINS.length]}
      style:filter={theme.blur ? `blur(${theme.blur}px)` : null}
    />
  {/each}
  <div class="dim" style:opacity={theme.dim}></div>
  <div class="shade" style:opacity={Math.min(1, theme.dim * 2)}></div>
</div>

<style>
  .frame { position: absolute; inset: 0; overflow: hidden; }
  .slide {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scale(var(--s0));
    animation: fade 2s ease both;
  }
  .drift .slide { animation: fade 2s ease both, drift var(--dur) linear both; }
  .still .slide { animation: none; }
  @keyframes fade {
    from { opacity: 0; }
  }
  @keyframes drift {
    from { transform: scale(var(--s0)); }
    to { transform: scale(calc(var(--s0) + 0.12)); }
  }
  .dim, .shade { position: absolute; inset: 0; }
  .dim { background: var(--paper); }
  /* A soft pool of shade behind the time. */
  .shade { background: radial-gradient(ellipse 55% 45% at 50% 50%, color-mix(in srgb, var(--paper) 45%, transparent), transparent); }
</style>
