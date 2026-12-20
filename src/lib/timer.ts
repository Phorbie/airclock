/**
 * Timer, Pomodoro and stopwatch state: plain values, so a running timer
 * survives a reload (kept in this browser per widget) and tests need no DOM.
 */
export interface TimerState {
  running: boolean;
  /** When it last started, epoch ms. */
  since: number;
  /** Time run before `since`. */
  acc: number;
  /** Stopwatch laps, newest first, as elapsed ms. */
  laps: number[];
}

export const idle = (): TimerState => ({ running: false, since: 0, acc: 0, laps: [] });
export const elapsed = (s: TimerState, now: number) => s.acc + (s.running ? Math.max(0, now - s.since) : 0);
export const start = (s: TimerState, now: number): TimerState => (s.running ? s : { ...s, running: true, since: now });
export const pause = (s: TimerState, now: number): TimerState =>
  s.running ? { ...s, running: false, acc: elapsed(s, now) } : s;
export const lap = (s: TimerState, now: number): TimerState => ({ ...s, laps: [elapsed(s, now), ...s.laps].slice(0, 30) });

export type Phase = 'focus' | 'break' | 'long';
export interface PomodoroAt {
  phase: Phase;
  /** Focus session 1 to 4. */
  round: number;
  /** ms left in this phase, and its length. */
  left: number;
  length: number;
  /** Counts phases since the start, to notice a change. */
  index: number;
}

/**
 * Where a Pomodoro stands after `ms` of running: four focus sessions with a
 * break after each, the fourth break three times as long, then again.
 */
export function pomodoro(ms: number, work: number, rest: number): PomodoroAt {
  const W = work * 60000, R = rest * 60000, L = rest * 3 * 60000;
  const plan: [Phase, number][] = [['focus', W], ['break', R], ['focus', W], ['break', R], ['focus', W], ['break', R], ['focus', W], ['long', L]];
  const cycle = 4 * W + 3 * R + L;
  const loops = Math.floor(ms / cycle);
  let t = ms - loops * cycle;
  for (let i = 0; i < plan.length; i++) {
    const [phase, length] = plan[i];
    if (t < length) return { phase, round: Math.floor(i / 2) + 1, left: length - t, length, index: loops * plan.length + i };
    t -= length;
  }
  return { phase: 'focus', round: 1, left: W, length: W, index: (loops + 1) * plan.length };
}

/** "4:05", "1:02:03", or with tenths "0:04.2". */
export function clockText(ms: number, tenths = false): string {
  const neg = ms < 0;
  const t = Math.abs(ms);
  const s = tenths ? Math.floor(t / 1000) : Math.ceil(t / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const body = (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(sec).padStart(2, '0');
  return (neg ? '−' : '') + body + (tenths ? '.' + Math.floor((t % 1000) / 100) : '');
}

const KEY = 'ac:timer:';
export function loadTimer(id: string): TimerState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY + id) ?? 'null');
    if (s && typeof s.acc === 'number' && typeof s.since === 'number') return { ...idle(), ...s };
  } catch {}
  return idle();
}
export function saveTimer(id: string, s: TimerState) {
  try {
    if (!s.running && !s.acc && !s.laps.length) localStorage.removeItem(KEY + id);
    else localStorage.setItem(KEY + id, JSON.stringify(s));
  } catch {}
}
