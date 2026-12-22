<!--
  The reading help every face that tells time as a picture shares. A screen
  reader hears the plain time, whatever the face draws. At the Time level the
  plain time sits small under the face. Peek shows the plain time over the
  face for four seconds: when the clock is tapped (or OK is pressed on a
  remote), and with "minute" also at each new minute.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';

  let { t, p, seconds, h12, lowPower, children }: FaceProps & { children: Snippet } = $props();

  const d = $derived(digital(t, { h12, pad: false }));
  const plain = $derived(`${d.hh}:${d.mm}${seconds ? ':' + d.ss : ''}${d.ap ? ' ' + d.ap : ''}`);
  // Peek shows hours and minutes: the time, not a ticking second.
  const brief = $derived(`${d.hh}:${d.mm}${d.ap ? ' ' + d.ap : ''}`);

  let el = $state<HTMLDivElement>();
  let peeking = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function peek() {
    peeking = true;
    clearTimeout(timer);
    timer = setTimeout(() => (peeking = false), 4000);
  }

  // A tap on the clock itself (not on the editor over it, not a preview), or OK on a remote.
  $effect(() => {
    if (p.peek === 'off' || !el) return;
    const stage = el.closest('.stage');
    if (!stage || stage.classList.contains('preview')) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (document.activeElement === document.body || !document.activeElement)) peek();
    };
    stage.addEventListener('pointerdown', peek);
    addEventListener('keydown', key);
    return () => {
      stage.removeEventListener('pointerdown', peek);
      removeEventListener('keydown', key);
      clearTimeout(timer);
    };
  });

  // Once a minute, on its own, for a screen nobody touches.
  let last = -1;
  $effect(() => {
    const m = t.mi;
    if (p.peek === 'minute' && last !== -1 && m !== last) peek();
    last = m;
  });
</script>

<div class="reading" role="img" aria-label={plain} bind:this={el}>
  <div class="art" aria-hidden="true">{@render children()}</div>
  {#if p.reading === 'time'}<div class="plain" aria-hidden="true">{plain}</div>{/if}
  {#if p.peek !== 'off'}
    <div class={['peek', { on: peeking, still: lowPower }]} aria-hidden="true"><span>{brief}</span></div>
  {/if}
</div>

<style>
  /* A face that washes the screen in its color (wash.ts). */
  :global(.stage[data-wash]) {
    --paper: var(--wash-bg);
    background-color: var(--wash-bg);
    transition: background-color 1.2s ease;
  }
  :global(.stage[data-wash] .widget) { --ink: var(--wash-ink); --accent: var(--wash-ink); }
  :global(.stage[data-wash] > .backdrop), :global(.stage[data-wash] > .wx) { display: none; }
  .reading {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: inherit;
  }
  .art { display: flex; flex-direction: column; align-items: inherit; }
  .plain {
    margin-top: 0.3em;
    font-size: 0.22em;
    line-height: 1.1;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .peek {
    position: absolute;
    inset: -0.1em;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0.12em;
    background: color-mix(in srgb, var(--paper) 82%, transparent);
    color: var(--ink);
    opacity: 0;
    transition: opacity 350ms ease;
    pointer-events: none;
  }
  .peek.on { opacity: 1; }
  .peek.still { transition: none; }
  .peek span {
    font-size: 0.62em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
