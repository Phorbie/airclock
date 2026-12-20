<!--
  Picks the scene to show: the first whose schedule applies, else the design
  itself. With "Change scene by" set, a tap or a swipe steps through them by
  hand (arrow keys always do), until the schedule next changes. Renders only
  the scene's name, briefly, when it changes by hand. Loaded only for designs
  with scenes.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ticker } from '../lib/ticker.svelte';
  import { daylight } from '../lib/sun';
  import { homeCoords } from '../lib/home';
  import { pickScene, sceneView } from '../lib/scenes';
  import type { Design } from '../lib/schema';

  let { design, force, onview }: { design: Design; force?: number; onview: (d: Design | null) => void } = $props();

  onMount(() => ticker.use());
  const portraitQuery = matchMedia('(orientation: portrait)');
  let portrait = $state(portraitQuery.matches);
  onMount(() => {
    const f = () => (portrait = portraitQuery.matches);
    portraitQuery.addEventListener('change', f);
    return () => {
      portraitQuery.removeEventListener('change', f);
      onview(null);
    };
  });

  const minute = $derived(Math.floor(ticker.now / 60000));
  const coords = $derived(homeCoords(design));
  const auto = $derived.by(() => {
    const now = new Date(minute * 60000);
    const h = now.getHours();
    const sunUp = coords ? daylight(now, coords.lat, coords.lon) === 'day' : h >= 7 && h < 19;
    return pickScene(design, { minute: h * 60 + now.getMinutes(), weekday: now.getDay(), sunUp, portrait });
  });

  // A scene chosen by hand holds until the schedule's own choice changes.
  let manual = $state<{ i: number; base: number } | null>(null);
  const count = $derived(design.scenes?.length ?? 0);
  const index = $derived(force ?? (manual && manual.base === auto && manual.i < count ? manual.i : auto));

  $effect(() => {
    onview(index >= 0 ? sceneView(design, index) : null);
  });

  let toast = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function step(by: number) {
    if (force !== undefined) return;
    const n = count + 1;
    const i = ((((index + 1 + by) % n) + n) % n) - 1;
    manual = { i, base: auto };
    toast = i < 0 ? 'Main' : design.scenes![i].name;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ''), 1400);
  }

  const mine = (e: Event) =>
    !(e.target as Element).closest?.('button, a, input, select, textarea, [data-tap], [role="dialog"], .panel');
  let down: { x: number; y: number; t: number } | null = null;
  function onDown(e: PointerEvent) {
    down = mine(e) ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  }
  function onUp(e: PointerEvent) {
    if (!down || force !== undefined) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    const how = design.display.switch;
    if (how === 'swipe' && Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (how === 'tap' && Math.hypot(dx, dy) < 10 && e.timeStamp - down.t < 500) step(1);
    down = null;
  }
  function onKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || !mine(e)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') step(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') step(-1);
  }
</script>

<svelte:window onpointerdown={onDown} onpointerup={onUp} onkeydown={onKey} />

{#if toast}
  <div class="toast" role="status">{toast}</div>
{/if}

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: max(24px, env(safe-area-inset-bottom));
    translate: -50% 0;
    z-index: 20;
    padding: 7px 14px;
    border-radius: 999px;
    font: 500 14px/1.2 system-ui, sans-serif;
    color: #fff;
    background: rgb(0 0 0 / 0.6);
    backdrop-filter: blur(8px);
    pointer-events: none;
  }
</style>
