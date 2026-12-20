<!--
  A kitchen timer, a Pomodoro or a stopwatch. Tap to start and pause; the
  running state is kept in this browser, so a reload carries on.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { chime, unlock } from '../../lib/chime';
  import { reducedMotion } from '../../lib/motion';
  import {
    clockText, elapsed, idle, lap, loadTimer, pause, pomodoro, saveTimer, start, type TimerState,
  } from '../../lib/timer';
  import type { TimerProps } from '../../lib/schema-more';

  let { p, id, edge, lowPower }: { p: TimerProps; id: string; edge: boolean; lowPower: boolean } = $props();
  const preview = getContext<boolean>('ac:preview');

  // svelte-ignore state_referenced_locally
  let s = $state<TimerState>(preview ? idle() : loadTimer(id));
  let now = $state(Date.now());
  const watch = $derived(p.mode === 'stopwatch');

  // Its own clock while running: tenths for a stopwatch, quarter seconds otherwise, seconds in low power.
  $effect(() => {
    if (!s.running) return;
    now = Date.now();
    const iv = setInterval(() => (now = Date.now()), lowPower ? 1000 : watch ? 100 : 250);
    return () => clearInterval(iv);
  });

  function set(next: TimerState) {
    s = next;
    if (!preview) saveTimer(id, next);
  }

  const ms = $derived(elapsed(s, now));
  const total = $derived(p.minutes * 60000);
  const pomo = $derived(p.mode === 'pomodoro' ? pomodoro(ms, p.work, p.rest) : null);
  const done = $derived(p.mode === 'timer' && ms >= total);
  const text = $derived(
    watch ? clockText(ms, !lowPower) : clockText(pomo ? pomo.left : Math.max(0, total - ms)),
  );
  const fraction = $derived(watch ? 0 : pomo ? 1 - pomo.left / pomo.length : Math.min(1, ms / total));
  const PHASES = { focus: 'Focus', break: 'Break', long: 'Long break' };
  const head = $derived(
    done ? 'Done' : pomo ? (pomo.phase === 'focus' ? `Focus · ${pomo.round} of 4` : PHASES[pomo.phase]) : p.label,
  );

  // A timer stops at zero and rings once.
  $effect(() => {
    if (p.mode === 'timer' && s.running && ms >= total) {
      set({ ...s, running: false, acc: total });
      if (p.sound) chime('done');
    }
  });
  // A Pomodoro rings as each phase begins.
  let lastPhase = -1;
  $effect(() => {
    const i = pomo?.index ?? -1;
    if (s.running && lastPhase >= 0 && i !== lastPhase && p.sound) chime('phase');
    lastPhase = i;
  });

  function toggle() {
    unlock();
    const t = Date.now();
    now = t;
    if (done) set(idle());
    else set(s.running ? pause(s, t) : start(s, t));
  }
  const reset = () => set(idle());
  const mark = () => set(lap(s, Date.now()));
  const fresh = $derived(!s.running && !s.acc);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
  class={['timer', p.mode, { edge, running: s.running, done, still: reducedMotion() }]}
  onclick={p.controls ? undefined : toggle}
  data-tap={p.controls ? undefined : ''}
  role="timer"
  aria-label="{head || (watch ? 'Stopwatch' : 'Timer')} {text}"
>
  {#if head}<div class="head">{head}</div>{/if}
  <div class="time glyph" aria-hidden="true">{text}</div>
  {#if !watch}
    <div class="bar" aria-hidden="true"><span style:width="{fraction * 100}%"></span></div>
  {/if}
  {#if p.controls && !preview}
    <div class="controls">
      <button class="main" onclick={toggle} aria-label={done ? 'Reset' : s.running ? 'Pause' : fresh ? 'Start' : 'Resume'}>
        {#if s.running}
          <svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" /></svg>
        {:else if done}
          <svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4" /></svg>
        {:else}
          <svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" class="fill" /></svg>
        {/if}
      </button>
      {#if watch && s.running}
        <button onclick={mark} aria-label="Lap"><svg viewBox="0 0 24 24"><path d="M6 21V4M6 4h11l-2 4 2 4H6" /></svg></button>
      {:else if !fresh && !done}
        <button onclick={reset} aria-label="Reset"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4" /></svg></button>
      {/if}
    </div>
  {/if}
  {#if watch && s.laps.length}
    <ol class="laps" aria-label="Laps">
      {#each s.laps.slice(0, 3) as l, i (s.laps.length - i)}
        <li><span>Lap {s.laps.length - i}</span><span>{clockText(l - (s.laps[i + 1] ?? 0), true)}</span></li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .timer {
    display: flex;
    flex-direction: column;
    align-items: inherit;
    line-height: 1;
    white-space: nowrap;
  }
  .head { font-size: 0.2em; color: var(--muted); margin-bottom: 0.45em; }
  .time {
    font-size: 1em;
    font-weight: var(--wt, 200);
    font-variant-numeric: lining-nums tabular-nums;
    letter-spacing: calc(-0.02em + var(--track, 0em));
  }
  .bar {
    align-self: stretch;
    height: 0.035em;
    margin-top: 0.18em;
    border-radius: 1em;
    background: color-mix(in srgb, var(--ink) 12%, transparent);
    overflow: hidden;
  }
  .bar span { display: block; height: 100%; background: var(--accent-c, var(--ink)); border-radius: inherit; }
  .controls { display: flex; gap: 0.6em; margin-top: 0.7em; font-size: 0.17em; }
  button {
    width: 2.6em;
    height: 2.6em;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--ink) 22%, transparent);
    background: none;
    color: var(--ink);
    cursor: pointer;
    padding: 0;
  }
  button.main { background: color-mix(in srgb, var(--ink) 9%, transparent); }
  button:hover { border-color: var(--ink); }
  svg { width: 1.2em; height: 1.2em; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  svg .fill { fill: currentColor; }
  .laps { list-style: none; margin: 0.8em 0 0; padding: 0; font-size: 0.15em; color: var(--muted); display: grid; gap: 0.3em; }
  .laps li { display: flex; gap: 1.2em; justify-content: space-between; font-variant-numeric: tabular-nums; }
  .done .time { animation: pulse 1.2s ease-in-out infinite; color: var(--accent-c, var(--ink)); }
  .done.still .time { animation: none; }
  @keyframes pulse { 50% { opacity: 0.35; } }
  .edge .head { font-size: 0.85em; margin-bottom: 0.2em; }
  .edge .time { font-size: 2.4em; }
  .edge .bar { height: 0.14em; margin-top: 0.4em; }
  .edge .controls { font-size: 0.8em; margin-top: 0.6em; }
  .edge .laps { font-size: 0.75em; }
</style>
