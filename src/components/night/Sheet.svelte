<!--
  The bedside sheet: alarms, sleep sounds, and the talking clock. Opened from
  the bedside button beside Customize, or with A. Changes are kept on this
  device right away; nothing here is part of the design or its link.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ALARM_SOUNDS, SLEEP_SOUNDS, dayKey, newAlarm, nextRing, repeatLabel, untilLabel, type Alarm, type AlarmSound, type Night, type SleepSound } from '../../lib/alarms';

  let {
    night,
    change,
    timeText,
    now,
    next,
    audio,
    onclose,
    onsay,
  }: {
    night: Night;
    change: (n: Night) => void;
    timeText: (d: Date) => string;
    now: number;
    next: { alarm: Alarm; at: Date } | null;
    audio: boolean;
    onclose: () => void;
    onsay: () => void;
  } = $props();

  let editing = $state<string | null>(null);
  let panel: HTMLElement;

  const SOUND_NAMES: Record<SleepSound, string> = { off: 'Off', rain: 'Rain', waves: 'Waves', wind: 'Wind', fire: 'Fire', brown: 'Brown noise', weather: 'Weather' };
  const ALARM_NAMES: Record<AlarmSound, string> = { bells: 'Bells', birds: 'Birds', beeps: 'Beeps', none: 'Light only' };
  const TIMERS = [[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h'], [0, 'No limit']] as const;
  // Weekday initials in this language, Sunday first (the days bitmask's order).
  const DAYS = Array.from({ length: 7 }, (_, i) => ({
    bit: 1 << i,
    short: new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }),
    long: new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'long' }),
  }));

  const set = (id: string, patch: Partial<Alarm>) =>
    change({ ...night, alarms: night.alarms.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  function add() {
    const a = newAlarm(next ? next.alarm.time : '07:00');
    change({ ...night, alarms: [...night.alarms, a] });
    editing = a.id;
  }
  function remove(id: string) {
    change({ ...night, alarms: night.alarms.filter((a) => a.id !== id), snooze: night.snooze?.id === id ? undefined : night.snooze });
    editing = null;
  }
  const at = (a: Alarm) => {
    const [h, m] = a.time.split(':').map(Number);
    return timeText(new Date(2000, 0, 1, h, m));
  };
  const dateText = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  function pick(sound: SleepSound) {
    change({ ...night, sound, until: sound === 'off' || !night.minutes ? 0 : Date.now() + night.minutes * 60_000 });
  }
  function timer(minutes: number) {
    change({ ...night, minutes, until: night.sound === 'off' || !minutes ? 0 : Date.now() + minutes * 60_000 });
  }
  let previewing: typeof import('../../lib/noise') | undefined;
  async function hear(kind: AlarmSound) {
    previewing ??= await import('../../lib/noise');
    previewing.preview(kind);
  }

  // Focus goes back where it came from (the Bedside button, for a remote).
  const opener = document.activeElement as HTMLElement | null;
  onMount(() => {
    panel.focus();
    return () => {
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    };
  });
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    }
  }
</script>

<div class="scrim" role="presentation" onpointerdown={onclose}></div>
<div class="sheet" role="dialog" aria-label="Bedside" aria-modal="true" tabindex="-1" bind:this={panel} onkeydown={key}>
  <header>
    <div>
      <h2>Bedside</h2>
      <p class="sub">
        {#if next}Next alarm {timeText(next.at)}, {untilLabel(next.at.getTime() - now)}{:else}No alarm set{/if}
      </p>
    </div>
    <button class="x" aria-label="Close" onclick={onclose}>×</button>
  </header>

  <h3>Alarms</h3>
  {#each night.alarms as a (a.id)}
    {const open = $derived(editing === a.id)}
    {const ring = $derived(nextRing({ ...a, skip: undefined }, new Date(now)))}
    <div class={['alarm', { open, off: !a.on }]}>
      <div class="row">
        <button class="time" aria-expanded={open} onclick={() => (editing = open ? null : a.id)}>
          <span class="big">{at(a)}</span>
          <span class="meta">
            {repeatLabel(a.days)}{a.sunrise ? ' · Sunrise' : ''}{a.skip ? ` · Skips ${dateText(new Date(a.skip + 'T12:00'))}` : ''}
          </span>
        </button>
        <button class="switch" role="switch" aria-checked={a.on} aria-label="Alarm at {at(a)}" onclick={() => set(a.id, { on: !a.on })}></button>
      </div>
      {#if open}
        <div class="edit">
          <label class="line">
            <span>Time</span>
            <input type="time" value={a.time} onchange={(e) => e.currentTarget.value && set(a.id, { time: e.currentTarget.value, on: true })} />
          </label>
          <div class="days" role="group" aria-label="Repeat on">
            {#each DAYS as d (d.bit)}
              <button
                class={['day', { on: a.days & d.bit }]}
                aria-pressed={!!(a.days & d.bit)}
                aria-label={d.long}
                onclick={() => set(a.id, { days: a.days ^ d.bit })}>{d.short}</button
              >
            {/each}
          </div>
          <p class="hint">{a.days ? `Repeats: ${repeatLabel(a.days)}` : 'Rings once. Pick days to repeat it.'}</p>
          <label class="line">
            <span>Sunrise<small>The screen warms over the half hour before.</small></span>
            <button class="switch" role="switch" aria-checked={a.sunrise} aria-label="Sunrise" onclick={() => set(a.id, { sunrise: !a.sunrise })}></button>
          </label>
          <div class="line"><span>Sound<small>Starts soft and grows over a minute.</small></span></div>
          <div class="chips" role="radiogroup" aria-label="Alarm sound">
            {#each ALARM_SOUNDS as s (s)}
              <button role="radio" aria-checked={a.sound === s} class={['chip', { on: a.sound === s }]} onclick={() => (set(a.id, { sound: s }), hear(s))}>{ALARM_NAMES[s]}</button>
            {/each}
          </div>
          <div class="actions">
            {#if a.days && a.on && ring}
              {#if a.skip}
                <button class="link" onclick={() => set(a.id, { skip: undefined })}>Don’t skip {dateText(new Date(a.skip + 'T12:00'))}</button>
              {:else}
                <button class="link" onclick={() => set(a.id, { skip: dayKey(ring) })}>Skip {dateText(ring)}</button>
              {/if}
            {/if}
            <button class="link danger" onclick={() => remove(a.id)}>Delete</button>
          </div>
        </div>
      {/if}
    </div>
  {/each}
  <button class="add" onclick={add}>+ Add alarm</button>

  <h3>Sleep sounds</h3>
  <div class="chips" role="radiogroup" aria-label="Sleep sound">
    {#each SLEEP_SOUNDS as s (s)}
      <button role="radio" aria-checked={night.sound === s} class={['chip', { on: night.sound === s }]} onclick={() => pick(s)}>{SOUND_NAMES[s]}</button>
    {/each}
  </div>
  {#if night.sound === 'weather'}<p class="hint">Rain when it rains, wind in snow or a gale, otherwise brown noise.</p>{/if}
  <label class="line">
    <span>Volume</span>
    <input type="range" min="0" max="1" step="0.05" value={night.volume} oninput={(e) => change({ ...night, volume: +e.currentTarget.value })} />
  </label>
  <div class="line"><span>Stop after</span></div>
  <div class="chips" role="radiogroup" aria-label="Stop after">
    {#each TIMERS as [m, label] (m)}
      <button role="radio" aria-checked={night.minutes === m} class={['chip', { on: night.minutes === m }]} onclick={() => timer(m)}>{label}</button>
    {/each}
  </div>
  {#if night.sound !== 'off' && night.until > now}<p class="hint">Fades out at {timeText(new Date(night.until))}.</p>{/if}

  <h3>Bedside</h3>
  <label class="line">
    <span>Say the time when I tap the clock</span>
    <button class="switch" role="switch" aria-checked={night.speak} aria-label="Say the time when I tap the clock" onclick={() => change({ ...night, speak: !night.speak })}></button>
  </label>
  <div class="line">
    <span>Brightness {Math.round(night.bright * 100)}%<small>Swipe up or down on the clock to change it.</small></span>
    {#if night.bright < 1}<button class="link" onclick={() => change({ ...night, bright: 1 })}>Full</button>{/if}
  </div>
  <button class="link say" onclick={onsay}>Say the time now</button>

  <p class="note">
    {#if !audio && (night.alarms.some((a) => a.on) || night.sound !== 'off')}<strong>Tap the clock once after it loads so sound can play.</strong>{/if}
    Alarms and sounds play only while this page is open on a screen that stays on. Keep the device plugged in, with this tab in front. They belong to this device and are not part of the link.
  </p>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 24; }
  .sheet {
    --fg: #f2f2f4;
    --mute: #a0a0a8;
    --line: rgb(255 255 255 / 0.1);
    --raise: rgb(255 255 255 / 0.07);
    --acc: #4f8cff;
    position: fixed;
    right: max(12px, env(safe-area-inset-right));
    bottom: max(12px, env(safe-area-inset-bottom));
    z-index: 25;
    width: min(420px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 18px 18px 14px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: rgb(20 21 24 / 0.98);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.5);
    color: var(--fg);
    font: 14px/1.4 var(--ui-font, system-ui, sans-serif);
    outline: none;
    animation: up 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    touch-action: pan-y;
    user-select: none;
  }
  :global(html.tv) .sheet { zoom: 1.4; }
  @keyframes up { from { opacity: 0; translate: 0 16px; } }
  header { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
  h2 { margin: 0; font-size: 19px; font-weight: 600; }
  .sub { margin: 2px 0 0; color: var(--mute); }
  h3 { margin: 20px 0 8px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--mute); }
  button { font: inherit; color: inherit; cursor: pointer; }
  .x { width: 32px; height: 32px; border: 0; border-radius: 50%; background: var(--raise); font-size: 20px; line-height: 1; }
  .alarm { border-radius: 12px; background: var(--raise); margin-bottom: 8px; }
  .alarm.off .big, .alarm.off .meta { opacity: 0.45; }
  .row { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 14px; }
  .time { flex: 1; display: grid; gap: 1px; padding: 0; border: 0; background: none; text-align: left; }
  .big { font-size: 28px; font-weight: 300; font-variant-numeric: tabular-nums; line-height: 1.1; }
  .meta { color: var(--mute); font-size: 13px; }
  .edit { display: grid; gap: 10px; padding: 2px 14px 14px; border-top: 1px solid var(--line); }
  .line { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 8px; }
  .line span { display: grid; }
  .line small { color: var(--mute); font-size: 12px; }
  input[type='time'] {
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: rgb(0 0 0 / 0.3);
    color: var(--fg);
    font: inherit;
    font-size: 16px;
    color-scheme: dark;
  }
  input[type='range'] { width: 55%; accent-color: var(--acc); }
  .days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .day { aspect-ratio: 1; max-height: 40px; border: 1px solid var(--line); border-radius: 50%; background: none; font-weight: 600; font-size: 13px; }
  .day.on { background: var(--acc); border-color: transparent; color: #fff; }
  .hint { margin: 0; color: var(--mute); font-size: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 7px 12px; border: 1px solid var(--line); border-radius: 999px; background: none; font-size: 13px; }
  .chip.on { background: var(--acc); border-color: transparent; color: #fff; }
  .actions { display: flex; justify-content: space-between; gap: 12px; padding-top: 4px; }
  .link { padding: 4px 0; border: 0; background: none; color: var(--acc); }
  .danger { color: #ff6b6b; margin-left: auto; }
  .add { width: 100%; padding: 11px; border: 1px dashed var(--line); border-radius: 12px; background: none; color: var(--acc); }
  .say { display: block; margin-top: 6px; }
  .switch {
    flex: none;
    width: 44px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.2);
    position: relative;
    transition: background 150ms;
  }
  .switch::after {
    content: '';
    position: absolute;
    left: 3px;
    top: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    transition: translate 150ms;
  }
  .switch[aria-checked='true'] { background: var(--acc); }
  .switch[aria-checked='true']::after { translate: 18px 0; }
  .note { margin: 18px 0 2px; color: var(--mute); font-size: 12px; }
  .note strong { display: block; color: #ffcf6b; font-weight: 500; margin-bottom: 4px; }
  button:focus-visible, input:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
</style>
