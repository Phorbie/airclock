<!--
  The way into the editor: a quiet "Customize" button. On a first visit it
  shows for five seconds, then fades; after that it appears while the pointer
  moves and fades when it rests. Loaded only once someone moves or touches.
-->
<script lang="ts">
  import { onMount } from 'svelte';

  let { onopen, first = false }: { onopen: () => void; first?: boolean } = $props();

  let awake = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wake = (ms = 2800) => {
    awake = true;
    clearTimeout(timer);
    timer = setTimeout(() => (awake = false), ms);
  };

  onMount(() => {
    wake(first ? 5000 : 2800);
    const onMove = () => wake();
    addEventListener('pointermove', onMove);
    addEventListener('pointerdown', onMove);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onMove);
    };
  });
</script>

<button class={['launch', { awake }]} onclick={onopen} aria-label="Customize this clock" title="Customize (E)">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
  <span>Customize</span>
</button>

<style>
  .launch {
    position: fixed;
    right: max(14px, env(safe-area-inset-right));
    bottom: max(14px, env(safe-area-inset-bottom));
    z-index: 10;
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
    opacity: 0;
    translate: 0 6px;
    pointer-events: none;
    transition: opacity 500ms ease, translate 500ms ease;
  }
  .launch.awake, .launch:focus-visible {
    opacity: 0.85;
    translate: 0 0;
    pointer-events: auto;
  }
  .launch:hover { opacity: 1; }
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
