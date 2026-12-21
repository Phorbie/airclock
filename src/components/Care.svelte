<!--
  Display care, for screens that stay on: a slow pixel shift against burn-in,
  dimming at night or between set hours, a black screen during off hours
  (a tap wakes it for a minute; in kiosk mode the screen may sleep), and a
  soft chime on the hour. Loaded only when one of these is on, and not while
  editing.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ticker } from '../lib/ticker.svelte';
  import { daylight } from '../lib/sun';
  import { homeCoords } from '../lib/home';
  import type { Design } from '../lib/schema';

  let { design }: { design: Design } = $props();
  const d = $derived(design.display);

  onMount(() => ticker.use());
  const minute = $derived(Math.floor(ticker.now / 60000));
  const local = $derived(new Date(minute * 60000));
  const mins = $derived(local.getHours() * 60 + local.getMinutes());
  const hm = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
  /** Inside a from–until window; one that ends before it starts runs overnight. */
  const within = (from: string, to: string) => {
    if (!from || !to || from === to) return false;
    const a = hm(from), b = hm(to);
    return a < b ? mins >= a && mins < b : mins >= a || mins < b;
  };

  const coords = $derived(d.dim === 'night' ? homeCoords(design) : undefined);
  const dimmed = $derived(
    d.dim === 'hours'
      ? within(d.dimFrom, d.dimTo)
      : d.dim === 'night' &&
          (coords ? daylight(local, coords.lat, coords.lon) !== 'day' : local.getHours() < 7 || local.getHours() >= 19),
  );

  // Off hours: black, until a tap wakes the screen for a minute.
  let wokeUntil = $state(0);
  const offHours = $derived(d.off && within(d.offFrom, d.offTo));
  const asleep = $derived(offHours && ticker.now > wokeUntil);
  $effect(() => {
    const root = document.documentElement;
    if (asleep) root.dataset.sleep = '1';
    else delete root.dataset.sleep;
    dispatchEvent(new CustomEvent('ac:sleep', { detail: asleep }));
  });
  function wake() {
    if (offHours) wokeUntil = Date.now() + 60_000;
  }

  // Burn-in: every three minutes the picture moves a few pixels around a small loop.
  const ORBIT = [[0, 0], [2, 1], [3, -1], [1, -3], [-2, -2], [-3, 1], [-1, 3], [1, 2]];
  $effect(() => {
    const screen = document.querySelector<HTMLElement>('main.screen');
    if (!screen) return;
    const [x, y] = d.shift ? ORBIT[Math.floor(minute / 3) % ORBIT.length] : [0, 0];
    screen.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
    return () => (screen.style.transform = '');
  });

  // Chime on the hour (and quarters): sound needs a first tap, and never sounds while the screen is off.
  let sound: typeof import('../lib/chime') | undefined;
  $effect(() => {
    if (d.chime === 'off') return;
    void import('../lib/chime').then((m) => (sound = m));
    const unlock = () => sound?.unlock();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    return () => {
      removeEventListener('pointerdown', unlock);
      removeEventListener('keydown', unlock);
    };
  });
  let heard = -1;
  $effect(() => {
    const m = minute;
    if (heard < 0 || m === heard || d.chime === 'off' || asleep) {
      heard = m;
      return;
    }
    heard = m;
    const mm = local.getMinutes();
    if (mm === 0) sound?.chime('hour', local.getHours() % 12 || 12);
    else if (d.chime === 'quarters' && mm % 15 === 0) sound?.chime('quarter');
  });
</script>

<svelte:window onpointerdown={wake} onkeydown={wake} />

<div class={['dim', { on: dimmed && !asleep }]} style:--level={d.dimLevel} aria-hidden="true"></div>
{#if asleep}
  <div class="off" role="presentation"></div>
{/if}

<style>
  .dim {
    position: fixed;
    inset: 0;
    z-index: 15;
    background: #000;
    opacity: 0;
    pointer-events: none;
    transition: opacity 4s ease;
  }
  .dim.on { opacity: var(--level); }
  .off {
    position: fixed;
    inset: 0;
    z-index: 16;
    background: #000;
    cursor: none;
  }
</style>
