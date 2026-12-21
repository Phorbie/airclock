<!--
  The ways in: a quiet "Customize" button, and beside it the bedside button
  (alarms and sleep sounds), which shows the next alarm when one is set. On a
  first visit they show for five seconds, then fade; after that they appear
  while the pointer moves and fade when it rests. Loaded only once someone
  moves or touches.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { CHANGED, load, nextOf } from '../lib/alarms';

  let { onopen, onnight, first = false }: { onopen: () => void; onnight: () => void; first?: boolean } = $props();

  let awake = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wake = (ms = 2800) => {
    awake = true;
    clearTimeout(timer);
    timer = setTimeout(() => (awake = false), ms);
  };

  let alarm = $state('');
  const readAlarm = () => {
    const next = nextOf(load(), new Date());
    alarm = next ? next.at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  };

  onMount(() => {
    wake(first ? 5000 : 2800);
    readAlarm();
    const onMove = () => {
      if (!awake) readAlarm();
      wake();
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerdown', onMove);
    addEventListener(CHANGED, readAlarm);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onMove);
      removeEventListener(CHANGED, readAlarm);
    };
  });
</script>

<div class={['launch', { awake }]}>
  <button class={{ icon: !alarm }} onclick={onnight} aria-label={alarm ? `Bedside: alarm at ${alarm}` : 'Bedside: alarms and sleep sounds'} title="Alarms and sleep sounds (A)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="7" /><path d="M12 9.5V13l2.2 1.6M5 4.5 3 6.5M19 4.5l2 2" /></svg>
    {#if alarm}<span>{alarm}</span>{/if}
  </button>
  <button onclick={onopen} aria-label="Customize this clock" title="Customize (E)">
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
