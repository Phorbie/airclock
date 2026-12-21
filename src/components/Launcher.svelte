<!--
  The ways in: a quiet "Customize" button, and beside it the bedside button
  (alarms and sleep sounds), which shows the next alarm when one is set, a
  button that pairs a phone to edit this screen (lit while paired), and a
  switch that keeps this screen on (not shown in kiosk mode, which always
  does, or where the browser cannot), and a fullscreen button (not shown
  where the page cannot go fullscreen, as on an iPhone). While they are
  loaded a double click or double tap on the clock toggles fullscreen too
  (kiosk mode has its own). On a
  first visit they show for five seconds, then fade; after that they appear
  while the pointer moves and fade when it rests. A key on a remote or keyboard
  calls them up with Customize focused (`summon` counts those presses); the
  arrows move between them and Esc puts them away. Loaded only once someone
  moves, touches or presses a key.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { CHANGED, load, nextOf } from '../lib/alarms';
  import { installArrows } from '../lib/spatial';
  import { canKeepAwake } from '../lib/awake';
  import { canFullscreen, doubleTapFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from '../lib/fullscreen';

  let {
    onopen,
    onnight,
    first = false,
    summon = 0,
    awake = false,
    onawake,
    paired = false,
    onpair,
    kiosk = false,
  }: {
    onopen: () => void;
    onnight: () => void;
    first?: boolean;
    summon?: number;
    awake?: boolean;
    onawake?: (on: boolean) => void;
    paired?: boolean;
    onpair?: () => void;
    kiosk?: boolean;
  } = $props();
  const lockable = canKeepAwake();
  let customize = $state<HTMLButtonElement>();
  let full = $state(isFullscreen());
  let fullable = $state(canFullscreen());

  let shown = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wake = (ms = 2800) => {
    shown = true;
    clearTimeout(timer);
    timer = setTimeout(() => (shown = false), ms);
  };

  let alarm = $state('');
  const readAlarm = () => {
    const next = nextOf(load(), new Date());
    alarm = next ? next.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  };

  $effect(() => {
    if (!summon || !customize) return;
    wake(8000);
    customize.focus();
  });

  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    (document.activeElement as HTMLElement | null)?.blur();
    shown = false;
  }

  onMount(() => {
    installArrows();
    wake(first ? 5000 : 2800);
    readAlarm();
    const onMove = () => {
      if (!shown) readAlarm();
      wake();
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerdown', onMove);
    addEventListener(CHANGED, readAlarm);
    const stopChange = onFullscreenChange(() => ((full = isFullscreen()), (fullable = canFullscreen())));
    const stopTaps = kiosk ? undefined : doubleTapFullscreen();
    return () => {
      stopChange();
      stopTaps?.();
      clearTimeout(timer);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onMove);
      removeEventListener(CHANGED, readAlarm);
    };
  });
</script>

<div class={['launch', { awake: shown }]} onkeydown={key} role="toolbar" aria-label="Clock options" tabindex="-1">
  {#if onawake && lockable}
    <button
      class={['icon', { on: awake }]}
      aria-pressed={awake}
      onclick={() => onawake(!awake)}
      aria-label="Keep this screen on"
      title={awake ? 'This screen stays on' : 'Keep this screen on'}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
    </button>
  {/if}
  {#if onpair}
    <button class={['icon', { on: paired }]} onclick={onpair} aria-label="Edit from your phone" title={paired ? 'Paired with a phone' : 'Edit from your phone'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2" /></svg>
    </button>
  {/if}
  <button class={{ icon: !alarm }} onclick={onnight} aria-label={alarm ? `Bedside: alarm at ${alarm}` : 'Bedside: alarms and sleep sounds'} title="Alarms and sleep sounds (A)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7" /><path d="M12 9.5V13l2.2 1.6M5 4.5 3 6.5M19 4.5l2 2" /></svg>
    {#if alarm}<span>{alarm}</span>{/if}
  </button>
  {#if fullable}
    <button class="icon" aria-pressed={full} onclick={toggleFullscreen} aria-label="Fullscreen" title={full ? 'Leave fullscreen (F, or double-click)' : 'Fullscreen (F, or double-click the clock)'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'} /></svg>
    </button>
  {/if}
  <button bind:this={customize} onclick={onopen} aria-label="Customize this clock" title="Customize (E)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
    <span>Customize</span>
  </button>
</div>

<style>
  .launch {
    position: fixed;
    right: max(14px, env(safe-area-inset-right));
    bottom: max(14px, env(safe-area-inset-bottom));
    z-index: 10;
    display: flex;
    gap: 8px;
    opacity: 0;
    translate: 0 6px;
    pointer-events: none;
    transition: opacity 500ms ease, translate 500ms ease;
  }
  .launch.awake, .launch:focus-within {
    opacity: 0.85;
    translate: 0 0;
    pointer-events: auto;
  }
  .launch:hover { opacity: 1; }
  button {
    height: 40px;
    padding: 0 16px 0 13px;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid color-mix(in srgb, var(--ink) 16%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--paper) 72%, transparent);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    color: var(--ink);
    font: 500 14px/1 var(--ui-font);
    cursor: pointer;
  }
  button.icon { padding: 0 11px; }
  button.on { background: var(--ink); color: var(--paper); border-color: transparent; }
  /* Across a room: larger, and clear of the screen's edge. */
  :global(html.tv) .launch { right: 3vw; bottom: 4vh; gap: 14px; }
  :global(html.tv) .launch button { height: 60px; padding: 0 26px 0 20px; gap: 12px; font-size: 22px; }
  :global(html.tv) .launch button.icon { padding: 0 17px; }
  :global(html.tv) .launch svg { width: 26px; height: 26px; }
  svg {
    width: 17px;
    height: 17px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
