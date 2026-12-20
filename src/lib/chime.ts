/**
 * Soft tones from Web Audio: the timer's alarm and the hourly chime. Browsers
 * allow sound only after a person has touched the page, so `unlock` runs on
 * the first tap.
 */
let ctx: AudioContext | undefined;

export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {}
}

/** One bell-like note. */
function note(freq: number, at: number, length = 1.6, gain = 0.18) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  g.connect(ctx.destination);
  for (const [mul, level] of [[1, 1], [2.76, 0.25], [5.4, 0.08]]) {
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.frequency.value = freq * mul;
    og.gain.value = level;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + length);
  }
}

/** `done`: three rising notes. `phase`: two. `hour`: one low note per strike (up to 12). `quarter`: one high note. */
export function chime(kind: 'done' | 'phase' | 'hour' | 'quarter', strikes = 1) {
  if (!ctx || ctx.state !== 'running') return;
  if (kind === 'done') [660, 830, 990].forEach((f, i) => note(f, i * 0.28));
  else if (kind === 'phase') [740, 990].forEach((f, i) => note(f, i * 0.3));
  else if (kind === 'quarter') note(1170, 0, 1.2, 0.12);
  else for (let i = 0; i < Math.min(12, strikes); i++) note(392, i * 1.1, 2.2);
}
