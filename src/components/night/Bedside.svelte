<!--
  The bedside: alarms that ring (with a sunrise over the half hour before),
  sleep sounds with a timer, brightness by swiping up or down, and the time
  said aloud on a tap. All of it belongs to this device. Loaded on the first
  touch, or at once when alarms or sounds are set; the sheet that sets them
  loads when opened.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Design, Location } from '../../lib/schema';
  import { uses12h } from '../../lib/time';
  import { CHANGED, KEY, SNOOZE_MIN, due, load, nextOf, rang, save, sunrise, type Alarm, type Night } from '../../lib/alarms';

  let { design, editing, open = $bindable(false) }: { design: Design; editing: boolean; open?: boolean } = $props();

  let n = $state<Night>(load());
  let now = $state(Date.now());
  let ringing = $state<Alarm | null>(null);
  let ringingSince = $state(0);
  let audioOk = $state(false);
  type Noise = typeof import('../../lib/noise');
  let noise: Noise | undefined;
  const sound = () => import('../../lib/noise').then((m) => (noise = m));

  const h12 = $derived(uses12h(String(design.widgets.find((w) => w.type === 'clock')?.props.hours ?? 'auto')));
  const timeText = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: h12 });
  const alarmsOn = $derived(n.alarms.some((a) => a.on));
  const soundOn = $derived(n.sound !== 'off' && (!n.until || n.until > now));

  function change(next: Night) {
    // Picking a sound is a tap: start sound inside it, as phones require.
    if (next.sound !== 'off' && next.sound !== n.sound) unlock();
    n = next;
    save(next);
  }

  onMount(() => {
    const reload = () => (n = load());
    const onStorage = (e: StorageEvent) => e.key === KEY && reload();
    addEventListener(CHANGED, reload);
    addEventListener('storage', onStorage);
    let last = new Date();
    const id = setInterval(() => {
      const t = new Date();
      now = t.getTime();
      if (!ringing) {
        const a = due(n, last, t);
        if (a) ring(a);
      } else if (now - ringingSince > 20 * 60_000) stop();
      last = t;
    }, 1000);
    // Swipes need the browser to leave vertical drags to the page.
    const screen = document.querySelector<HTMLElement>('main.screen');
    if (screen) screen.style.touchAction = 'none';
    return () => {
      clearInterval(id);
      removeEventListener(CHANGED, reload);
      removeEventListener('storage', onStorage);
    };
  });

  // ---- Sound: unlocked during a tap or key press (a browser starts sound in
  // nothing else); sleep sounds follow the settings. The sound module loads
  // ahead, while the sheet is open or something is set, so that the unlock
  // itself can run inside the tap rather than after a wait.
  function unlock() {
    if (audioOk) return;
    if (!alarmsOn && !soundOn && !ringing && !open) return;
    if (noise) audioOk = noise.unlock();
    else void sound().then((m) => (audioOk = m.unlock()));
  }
  $effect(() => {
    if (!(alarmsOn || soundOn || open)) return;
    void sound().then((m) => {
      m.onState(() => (audioOk = m.ready()));
      audioOk = m.ready();
    });
  });

  const weatherSound = $derived.by(() => {
    if (n.sound !== 'weather') return null;
    const w = design.theme.weather;
    if (['rain', 'storm'].includes(w)) return 'rain';
    if (['snow', 'fog'].includes(w)) return w === 'snow' ? 'wind' : 'waves';
    return null;
  });
  let liveSky = $state<string | null>(null);
  $effect(() => {
    // "Weather" with live or no weather drawn follows the forecast where the first weather widget is.
    if (n.sound !== 'weather' || weatherSound) return;
    const wx = design.widgets.find((w) => w.type === 'weather');
    let stop: (() => void) | undefined;
    let on = true;
    Promise.all([import('../../lib/weather.svelte'), import('../../lib/ambience')]).then(([{ feedFor }, { moodOf }]) => {
      if (!on) return;
      const feed = feedFor((wx?.props.place as Location) ?? 'auto', 'auto');
      stop = feed.use();
      const id = setInterval(() => {
        const m = moodOf('live', feed.reading ?? null);
        liveSky = !m ? null : m.rain ? 'rain' : m.snow || Math.abs(m.lean) > 0.5 ? 'wind' : m.fog ? 'waves' : 'brown';
      }, 5000);
      const prev = stop;
      stop = () => (prev?.(), clearInterval(id));
    });
    return () => {
      on = false;
      stop?.();
    };
  });

  const wanted = $derived(
    !soundOn || ringing ? 'off' : n.sound === 'weather' ? (weatherSound ?? liveSky ?? 'brown') : n.sound,
  );
  $effect(() => {
    const kind = wanted;
    const vol = n.volume;
    if (kind === 'off') return void noise?.stop(ringing ? 0.3 : 2);
    void sound().then((m) => {
      m.unlock();
      m.play(kind as Parameters<Noise['play']>[0], vol);
    });
  });
  // The timer: fade over the last minute, then off.
  $effect(() => {
    if (!soundOn || !n.until || !noise) return;
    const left = n.until - now;
    if (left < 60_000) noise.setVolume(n.volume * Math.max(0, left / 60_000), 1);
  });
  $effect(() => {
    if (n.sound !== 'off' && n.until && n.until <= now) change({ ...n, sound: 'off', until: 0 });
  });

  // ---- Alarms.
  function ring(a: Alarm) {
    ringing = a;
    ringingSince = Date.now();
    void sound().then((m) => m.startAlarm(a.sound));
    if (n.snooze?.id === a.id) change({ ...n, snooze: undefined });
  }
  function snooze() {
    if (!ringing) return;
    noise?.stopAlarm();
    change({ ...n, snooze: { id: ringing.id, until: Date.now() + SNOOZE_MIN * 60_000 } });
    ringing = null;
  }
  function stop() {
    if (!ringing) return;
    noise?.stopAlarm();
    change(rang(n, ringing.id));
    ringing = null;
  }

  const dawn = $derived(alarmsOn ? sunrise(n, new Date(now)) : 0);
  const next = $derived(nextOf(n, new Date(now)));

  // ---- Keep the screen on and the page loaded while something is set.
  const keep = $derived(alarmsOn || soundOn || !!ringing);
  $effect(() => {
    const root = document.documentElement;
    if (!keep) return;
    root.dataset.keep = '1';
    let lock: { release(): Promise<void> } | null = null;
    const wake = async () => {
      if (document.hidden || lock) return;
      try {
        lock = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void>; addEventListener(e: string, f: () => void): void }> } }).wakeLock?.request('screen') ?? null;
        (lock as { addEventListener?: (e: string, f: () => void) => void } | null)?.addEventListener?.('release', () => (lock = null));
      } catch {}
    };
    void wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      delete root.dataset.keep;
      document.removeEventListener('visibilitychange', wake);
      void lock?.release();
    };
  });

  // ---- Swipe up or down for brightness; a tap can say the time.
  const away = (e: Event) =>
    editing || open || !!(e.target as Element).closest?.('button, a, input, select, textarea, [role="dialog"], .panel, .launch');
  let drag: { x: number; y: number; t: number; b: number; on: boolean } | null = null;
  let toast = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function show(text: string) {
    toast = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ''), 1200);
  }
  function onDown(e: PointerEvent) {
    unlock();
    drag = away(e) || ringing || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, b: n.bright, on: false };
  }
  function onMove(e: PointerEvent) {
    if (!drag || (e.pointerType === 'mouse' && !e.buttons)) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on && Math.abs(dy) > 24 && Math.abs(dy) > 2 * Math.abs(dx)) drag.on = true;
    if (!drag.on) return;
    const b = Math.round(Math.min(1, Math.max(0.15, drag.b - dy / (innerHeight * 0.7))) * 100) / 100;
    n = { ...n, bright: b };
    show(`Brightness ${Math.round(b * 100)}%`);
  }
  function onUp(e: PointerEvent) {
    // A touch counts as a tap when the finger lifts, not when it lands.
    unlock();
    if (!drag) return;
    if (drag.on) save(n);
    else if (n.speak && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10 && e.timeStamp - drag.t < 500) say();
    drag = null;
  }
  function say() {
    try {
      speechSynthesis.cancel();
      speechSynthesis.speak(new SpeechSynthesisUtterance(`It's ${timeText(new Date())}`));
    } catch {}
  }

  function onKey(e: KeyboardEvent) {
    unlock();
    if (ringing) {
      if (e.key === ' ' || e.key.toLowerCase() === 's') snooze();
      else if (e.key === 'Enter' || e.key === 'Escape') stop();
      else return;
      e.preventDefault();
    }
  }

  // Hold to stop, tap to snooze.
  let holdStart = $state(0);
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  const HOLD = 1200;
  function ringDown() {
    holdStart = Date.now();
    holdTimer = setTimeout(() => {
      holdStart = 0;
      stop();
    }, HOLD);
  }
  function ringUp() {
    if (!holdStart) return;
    clearTimeout(holdTimer);
    holdStart = 0;
    snooze();
  }
  function ringCancel() {
    clearTimeout(holdTimer);
    holdStart = 0;
  }
</script>

<svelte:window onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onkeydown={onKey} />

{#if n.bright < 1 && !dawn && !ringing}
  <div class="shade" style:opacity={1 - n.bright} aria-hidden="true"></div>
{/if}
{#if dawn > 0 && !ringing}
  <div class="dawn" style:opacity={Math.min(1, dawn * 1.1)} aria-hidden="true"></div>
{/if}
{#if (alarmsOn || soundOn) && !audioOk && !ringing && !editing}
  <button class="allow" onclick={() => unlock()}>Tap here once to let sound play</button>
{/if}
{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if ringing}
  <div
    class="ring"
    role="alertdialog"
    aria-label="Alarm"
    data-since={new Date(ringingSince).toTimeString().slice(0, 8)}
    tabindex="-1"
    onpointerdown={ringDown}
    onpointerup={ringUp}
    onpointerleave={ringCancel}
    onpointercancel={ringCancel}
  >
    <div class="when">{timeText(new Date(now))}</div>
    <div class="what">{new Date(now).getHours() < 12 ? 'Good morning' : 'Alarm'}</div>
    <div class="how">
      <span>Tap to snooze {SNOOZE_MIN} min</span>
      <span class={['hold', { on: holdStart > 0 }]} style:--hold="{HOLD}ms">Hold to stop</span>
    </div>
  </div>
{/if}

{#if open}
  {#await import('./Sheet.svelte') then { default: Sheet }}
    <Sheet night={n} {change} {timeText} {now} {next} audio={audioOk} onclose={() => (open = false)} onsay={say} />
  {/await}
{/if}

<style>
  .shade, .dawn {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  .shade { z-index: 14; background: #000; transition: opacity 120ms linear; }
  /* The half hour before an alarm: light rises from the bottom of the screen. */
  .dawn {
    z-index: 17;
    mix-blend-mode: screen;
    background: radial-gradient(130% 95% at 50% 115%, #ffd9a0 0%, #ff9a5a 30%, #b4505a 55%, #3a1d3a 78%, #000 100%);
    transition: opacity 30s linear;
  }
  .allow {
    position: fixed;
    left: 50%;
    top: max(14px, env(safe-area-inset-top));
    translate: -50% 0;
    z-index: 18;
    padding: 9px 16px;
    border: 1px solid color-mix(in srgb, var(--ink) 18%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--paper) 80%, transparent);
    backdrop-filter: blur(10px);
    color: var(--ink);
    font: 500 14px/1.2 var(--ui-font, system-ui);
    cursor: pointer;
  }
  .toast {
    position: fixed;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    z-index: 19;
    padding: 10px 18px;
    border-radius: 999px;
    font: 500 15px/1.2 var(--ui-font, system-ui);
    color: #fff;
    background: rgb(0 0 0 / 0.6);
    backdrop-filter: blur(8px);
    pointer-events: none;
  }
  .ring {
    position: fixed;
    inset: 0;
    z-index: 30;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 2vmin;
    background: radial-gradient(130% 95% at 50% 115%, #ffd9a0 0%, #ff9a5a 30%, #b4505a 55%, #3a1d3a 80%, #160c1c 100%);
    color: #fff;
    font-family: var(--font, system-ui);
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
    cursor: pointer;
    animation: rise 1.2s ease both;
  }
  @keyframes rise { from { opacity: 0; } }
  .when { font-size: min(24vmin, 30vw); font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; }
  .what { font: 500 min(5vmin, 28px) / 1.2 var(--ui-font, system-ui); opacity: 0.9; }
  .how {
    margin-top: 5vmin;
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    justify-content: center;
    font: 500 15px/1 var(--ui-font, system-ui);
  }
  .how span {
    padding: 11px 18px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.16);
  }
  .hold { position: relative; overflow: hidden; isolation: isolate; }
  .hold::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: rgb(255 255 255 / 0.3);
    transform: scaleX(0);
    transform-origin: left;
  }
  .hold.on::before { transform: scaleX(1); transition: transform var(--hold) linear; }
</style>
