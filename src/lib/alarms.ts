/**
 * Alarms and the other bedside settings. They belong to this device, not to a
 * design, so they live in localStorage, never in the link. The timing here is
 * pure so a whole night can be tested without waiting for it.
 */

export type AlarmSound = 'bells' | 'birds' | 'beeps' | 'none';
export const ALARM_SOUNDS: readonly AlarmSound[] = ['bells', 'birds', 'beeps', 'none'];

export interface Alarm {
  id: string;
  /** "06:30", local time. */
  time: string;
  /** Weekdays it repeats on, bit 0 Sunday to bit 6 Saturday; 0 rings once. */
  days: number;
  on: boolean;
  /** Warm the screen over the half hour before. */
  sunrise: boolean;
  sound: AlarmSound;
  /** A local date ("2026-12-22") it does not ring on. */
  skip?: string;
}

export type SleepSound = 'off' | 'rain' | 'waves' | 'wind' | 'fire' | 'brown' | 'weather';
export const SLEEP_SOUNDS: readonly SleepSound[] = ['off', 'rain', 'waves', 'wind', 'fire', 'brown', 'weather'];

export interface Night {
  alarms: Alarm[];
  /** A sleep sound, how loud (0–1), and when it fades out (ms since 1970; 0 never). */
  sound: SleepSound;
  volume: number;
  until: number;
  /** Minutes a sleep sound plays for, 0 for no limit. */
  minutes: number;
  /** A tap on the clock says the time aloud. */
  speak: boolean;
  /** Screen brightness set by swiping, 0.15–1. */
  bright: number;
  /** An alarm snoozed until this time (ms). */
  snooze?: { id: string; until: number };
}

export const KEY = 'ac:night';
/** Fired on window when the bedside settings change. */
export const CHANGED = 'ac:night';
export const SNOOZE_MIN = 9;
export const SUNRISE_MIN = 30;
/** An alarm missed by more than this (the device was asleep) does not ring late. */
export const LATE_MIN = 30;

export const EMPTY: Night = { alarms: [], sound: 'off', volume: 0.5, until: 0, minutes: 30, speak: false, bright: 1 };

export function load(): Night {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') return { ...EMPTY, ...raw, alarms: Array.isArray(raw.alarms) ? raw.alarms.filter(valid) : [] };
  } catch {}
  return { ...EMPTY, alarms: [] };
}

export function save(n: Night) {
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {}
  dispatchEvent(new Event(CHANGED));
}

const valid = (a: Alarm) => !!a && typeof a.id === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) && Number.isInteger(a.days);

export const newAlarm = (time = '07:00'): Alarm => ({
  id: Math.random().toString(36).slice(2, 9),
  time,
  days: 0,
  on: true,
  sunrise: false,
  sound: 'bells',
});

/** A local date as "YYYY-MM-DD". */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The first time after `from` this alarm rings, ignoring snooze. Null when it is off. */
export function nextRing(a: Alarm, from: Date): Date | null {
  if (!a.on) return null;
  const [h, m] = a.time.split(':').map(Number);
  for (let i = 0; i < 9; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m);
    if (d <= from) continue;
    if (a.days && !(a.days & (1 << d.getDay()))) continue;
    if (a.skip === dayKey(d)) continue;
    return d;
  }
  return null;
}

/** The soonest ring among these alarms (counting a snooze), with its alarm. */
export function nextOf(n: Night, from: Date): { alarm: Alarm; at: Date } | null {
  let best: { alarm: Alarm; at: Date } | null = null;
  for (const a of n.alarms) {
    let at = nextRing(a, from);
    if (n.snooze?.id === a.id && n.snooze.until > from.getTime()) {
      const s = new Date(n.snooze.until);
      if (!at || s < at) at = s;
    }
    if (at && (!best || at < best.at)) best = { alarm: a, at };
  }
  return best;
}

/**
 * The alarm that should start ringing now, having last looked at `last`:
 * one whose ring (or snooze) fell after `last` and not after `now`, and not
 * more than LATE_MIN ago.
 */
export function due(n: Night, last: Date, now: Date): Alarm | null {
  if (now <= last) return null;
  const late = now.getTime() - LATE_MIN * 60_000;
  for (const a of n.alarms) {
    if (n.snooze?.id === a.id && n.snooze.until > last.getTime() && n.snooze.until <= now.getTime() && n.snooze.until > late) return a;
    const at = nextRing(a, last);
    if (at && at <= now && at.getTime() > late) return a;
  }
  return null;
}

/** How far into the sunrise before an alarm, 0 (not started) to 1 (ring time). */
export function sunrise(n: Night, now: Date): number {
  const next = nextOf({ ...n, alarms: n.alarms.filter((a) => a.sunrise), snooze: undefined }, now);
  if (!next) return 0;
  const left = (next.at.getTime() - now.getTime()) / 60_000;
  return left > SUNRISE_MIN ? 0 : 1 - left / SUNRISE_MIN;
}

/** After an alarm rings and is stopped: one that rings once switches off, and its skip is spent. */
export function rang(n: Night, id: string): Night {
  return {
    ...n,
    snooze: undefined,
    alarms: n.alarms.map((a) => (a.id === id ? { ...a, on: a.days ? a.on : false, skip: undefined } : a)),
  };
}

/** "Weekdays", "Every day", "Once", or the days' short names. */
export function repeatLabel(days: number, locale?: string): string {
  if (!days) return 'Once';
  if (days === 127) return 'Every day';
  if (days === 62) return 'Weekdays';
  if (days === 65) return 'Weekends';
  const names: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (days & (1 << i)) names.push(new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }));
  }
  return names.join(' ');
}

/** "in 7 h 48 min", "in 12 min", "in under a minute". */
export function untilLabel(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  if (min <= 1) return 'in under a minute';
  const h = Math.floor(min / 60);
  return h ? `in ${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `in ${min} min`;
}
