/**
 * Sounds made on the device with Web Audio, nothing downloaded: sleep sounds
 * (rain, waves, wind, fire, brown noise) and the alarm's rising tones.
 * Browsers start sound only during a tap or key press on the page, so `unlock`
 * runs inside one (phones accept nothing later); `ready` says whether sound can
 * play, and `onState` hears when that changes.
 *
 * Everything plays through one bus: rumble below hearing is cut (it only uses
 * up headroom), then a limiter keeps the loudest moments from clipping.
 */
import type { AlarmSound, SleepSound } from './alarms';

let ctx: AudioContext | undefined;
let bus: AudioNode | undefined;
const buffers: Record<string, AudioBuffer> = {};
let listener: (() => void) | undefined;

type Session = { audioSession?: { type: string } };
/**
 * On an iPhone, plays through the ringer's silent switch while something plays
 * (Safari 16.4 and later), as an alarm must; other apps' audio may resume after.
 */
function session(on: boolean) {
  try {
    const s = (navigator as Session).audioSession;
    if (s) s.type = on ? 'playback' : 'auto';
  } catch {}
}

export function unlock(): boolean {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = (ctx = new AC());
      const cut = c.createBiquadFilter();
      cut.type = 'highpass';
      cut.frequency.value = 45;
      const limit = c.createDynamicsCompressor();
      limit.threshold.value = -3;
      limit.knee.value = 0;
      limit.ratio.value = 20;
      limit.attack.value = 0.003;
      limit.release.value = 0.25;
      cut.connect(limit).connect(c.destination);
      bus = cut;
      c.onstatechange = () => listener?.();
    }
    if (ctx.state !== 'running') {
      void ctx.resume();
      // Older iPhones start only once something plays inside the tap.
      const blip = ctx.createBufferSource();
      blip.buffer = ctx.createBuffer(1, 1, 22050);
      blip.connect(ctx.destination);
      blip.start();
    }
  } catch {}
  return ready();
}

export const ready = () => ctx?.state === 'running';
/** Calls `f` when sound becomes able to play, or stops being able to (one listener). */
export const onState = (f: () => void) => void (listener = f);

/** Eight seconds of white, pink or brown noise, looped. */
function noise(kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  if (buffers[kind]) return buffers[kind];
  const c = ctx!;
  const n = c.sampleRate * 8;
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w * 0.5;
    else if (kind === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099;
      b1 = 0.963 * b1 + w * 0.2965;
      b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
  }
  // Ease the loop's seam.
  for (let i = 0; i < 2000; i++) d[n - 1 - i] = d[n - 1 - i] * (i / 2000) + d[i] * (1 - i / 2000);
  return (buffers[kind] = buf);
}

function source(kind: 'white' | 'pink' | 'brown'): AudioBufferSourceNode {
  const s = ctx!.createBufferSource();
  s.buffer = noise(kind);
  s.loop = true;
  s.loopStart = Math.random() * 4;
  return s;
}

function filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** A slow wobble on a parameter: `center` ± `depth` at `hz`. */
function lfo(param: AudioParam, center: number, depth: number, hz: number): OscillatorNode {
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.frequency.value = hz;
  g.gain.value = depth;
  param.value = center;
  o.connect(g).connect(param);
  return o;
}

interface Playing {
  kind: SleepSound;
  out: GainNode;
  nodes: AudioScheduledSourceNode[];
  timer?: ReturnType<typeof setInterval>;
}
let playing: Playing | null = null;

/** Builds a sleep sound into `out`; returns the sources to start and stop. */
function build(kind: SleepSound, out: GainNode): { nodes: AudioScheduledSourceNode[]; timer?: ReturnType<typeof setInterval> } {
  const c = ctx!;
  const nodes: AudioScheduledSourceNode[] = [];
  const chain = (src: AudioScheduledSourceNode, ...fx: AudioNode[]) => {
    nodes.push(src);
    let n: AudioNode = src;
    for (const f of fx) n = n.connect(f);
    n.connect(out);
  };
  const gain = (v: number) => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  if (kind === 'rain') {
    chain(source('pink'), filter('highpass', 500), filter('lowpass', 6500), gain(1.1));
    chain(source('brown'), filter('lowpass', 300), gain(0.5));
    // Heavier and lighter spells.
    const swell = gain(0.35);
    nodes.push(lfo(swell.gain, 0.35, 0.15, 0.05));
    chain(source('white'), filter('bandpass', 3500, 0.8), swell);
  } else if (kind === 'waves') {
    const lp = filter('lowpass', 800);
    const g = gain(0.6);
    nodes.push(lfo(lp.frequency, 800, 500, 0.075), lfo(g.gain, 0.6, 0.45, 0.075));
    chain(source('brown'), lp, g);
    // The surf: a hiss that rises with each wave.
    const hiss = gain(0.22);
    nodes.push(lfo(hiss.gain, 0.22, 0.18, 0.075));
    chain(source('pink'), filter('highpass', 1200), hiss);
  } else if (kind === 'wind') {
    const bp = filter('bandpass', 500, 1.4);
    const g = gain(0.9);
    nodes.push(lfo(bp.frequency, 520, 260, 0.06), lfo(bp.Q, 1.4, 0.6, 0.11), lfo(g.gain, 0.9, 0.5, 0.045));
    chain(source('pink'), bp, g);
    chain(source('brown'), filter('lowpass', 200), gain(0.3));
  } else if (kind === 'fire') {
    chain(source('brown'), filter('lowpass', 500), gain(0.5));
    // The roar of the flames, flickering.
    const roar = gain(0.3);
    nodes.push(lfo(roar.gain, 0.3, 0.12, 0.3));
    chain(source('pink'), filter('bandpass', 900, 0.6), roar);
    // Crackles: short clicks at random, planned a little ahead.
    const crack = filter('highpass', 1800);
    crack.connect(out);
    const timer = setInterval(() => {
      if (!ctx) return;
      const t = ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        if (Math.random() > 0.6) continue;
        const s = source('white');
        const g = ctx.createGain();
        const at = t + Math.random() * 0.4;
        const len = 0.006 + Math.random() * 0.03;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.65, at + 0.002);
        g.gain.exponentialRampToValueAtTime(0.001, at + len);
        s.connect(g).connect(crack);
        s.start(at);
        s.stop(at + len + 0.02);
      }
    }, 400);
    return { nodes, timer };
  } else {
    chain(source('brown'), filter('lowpass', 900), gain(1));
  }
  return { nodes };
}

/**
 * How much each sound is turned up or down, in dB, so that all of them are about
 * as loud (K-weighted, as streaming services measure loudness): about −14 LUFS
 * at full volume, as loud as music, and −23 half way. Measured in Chromium.
 */
const TRIM: Partial<Record<SleepSound, number>> = { rain: -3, waves: 2, wind: 4.5, fire: 4.5, brown: -1 };

/** Plays a sleep sound, fading in; another one playing fades out first. Volume 0–1. */
export function play(kind: SleepSound, volume: number) {
  if (!unlock() && !ctx) return;
  if (playing?.kind === kind) return setVolume(volume);
  stop(1.5);
  if (kind === 'off' || kind === 'weather') return;
  session(true);
  const c = ctx!;
  const out = c.createGain();
  out.gain.setValueAtTime(0, c.currentTime);
  out.gain.linearRampToValueAtTime(level(volume), c.currentTime + 3);
  const trim = c.createGain();
  trim.gain.value = 10 ** ((TRIM[kind] ?? 0) / 20);
  trim.connect(out).connect(bus!);
  const { nodes, timer } = build(kind, trim);
  for (const n of nodes) n.start();
  playing = { kind, out, nodes, timer };
}

/** The volume slider: half way is about 9 dB below full. */
const level = (v: number) => Math.max(0, Math.min(1, v)) ** 1.5;

export function setVolume(volume: number, over = 0.3) {
  if (!playing || !ctx) return;
  const g = playing.out.gain;
  g.cancelScheduledValues(ctx.currentTime);
  g.setValueAtTime(g.value, ctx.currentTime);
  g.linearRampToValueAtTime(level(volume), ctx.currentTime + over);
}

/** Fades the sleep sound out over `seconds`, then stops it. */
export function stop(seconds = 1.5) {
  if (!playing || !ctx) return;
  const p = playing;
  playing = null;
  const t = ctx.currentTime;
  p.out.gain.cancelScheduledValues(t);
  p.out.gain.setValueAtTime(p.out.gain.value, t);
  p.out.gain.linearRampToValueAtTime(0, t + seconds);
  clearInterval(p.timer);
  for (const n of p.nodes) n.stop(t + seconds + 0.05);
  setTimeout(() => {
    p.out.disconnect();
    if (!playing && !ring) session(false);
  }, (seconds + 0.2) * 1000);
}

export const nowPlaying = () => playing?.kind ?? 'off';

// ---------------------------------------------------------------------------
// The alarm: a short phrase, repeated, louder each time over the first minute.
// ---------------------------------------------------------------------------

let ring: { timer: ReturnType<typeof setInterval>; out: GainNode } | null = null;

function tone(out: AudioNode, freq: number, at: number, length: number, peak: number, type: OscillatorType = 'sine', slide = 0) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(out);
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, at + length * 0.6);
  o.connect(g);
  o.start(at);
  o.stop(at + length + 0.05);
}

function phrase(kind: AlarmSound, out: AudioNode, t: number): number {
  if (kind === 'bells') {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone(out, f, t + i * 0.32, 2.2, 0.3);
      tone(out, f * 2.76, t + i * 0.32, 0.8, 0.05);
    });
    return 3.2;
  }
  if (kind === 'birds') {
    for (let i = 0; i < 5; i++) {
      const at = t + i * 0.22 + Math.random() * 0.08;
      tone(out, 2600 + Math.random() * 900, at, 0.12, 0.18, 'sine', 1.35);
    }
    tone(out, 3200, t + 1.6, 0.25, 0.15, 'sine', 0.7);
    return 3 + Math.random();
  }
  if (kind === 'beeps') {
    for (let i = 0; i < 4; i++) tone(out, 880, t + i * 0.18, 0.12, 0.2, 'square');
    return 1.4;
  }
  return 1;
}

/** Starts the alarm sound: quiet at first, at full volume after a minute. */
export function startAlarm(kind: AlarmSound) {
  stopAlarm();
  if (kind === 'none' || (!unlock() && !ctx) || !ctx) return;
  session(true);
  const c = ctx;
  const out = c.createGain();
  out.gain.setValueAtTime(0.12, c.currentTime);
  out.gain.linearRampToValueAtTime(1, c.currentTime + 60);
  out.connect(bus!);
  let next = c.currentTime + 0.1;
  const plan = () => {
    while (next < c.currentTime + 1.5) next += phrase(kind, out, next) + 0.6;
  };
  plan();
  ring = { timer: setInterval(plan, 500), out };
}

export function stopAlarm() {
  if (!ring || !ctx) return;
  clearInterval(ring.timer);
  const out = ring.out;
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
  out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
  ring = null;
  setTimeout(() => {
    out.disconnect();
    if (!playing && !ring) session(false);
  }, 600);
}

/** A few seconds of an alarm sound, to choose one. */
export function preview(kind: AlarmSound) {
  if (kind === 'none' || (!unlock() && !ctx) || !ctx) return;
  session(true);
  const out = ctx.createGain();
  out.gain.value = 0.6;
  out.connect(bus!);
  phrase(kind, out, ctx.currentTime + 0.05);
  setTimeout(() => {
    out.disconnect();
    if (!playing && !ring) session(false);
  }, 4000);
}
