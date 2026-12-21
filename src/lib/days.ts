/**
 * Date arithmetic for the countdown, calendar and timeline widgets. Loaded
 * only with them. Wall times are read in a zone, so a countdown to midnight
 * on New Year's Eve in Tokyo ends at midnight in Tokyo.
 */
import { solarElevation } from './sun';
import { isoWeek, offsetMinutes, parts, type Parts } from './time';
import { CITIES } from './cities';
import type { Place, Zone } from './schema';

const DAY = 86400000;

/** The instant a wall time ("2027-01-01" or "2027-01-01T09:30") happens in `tz`. */
export function zonedTime(local: string, tz?: string): number {
  const [date, time = '00:00'] = local.split('T');
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // The offset at the guess, then again at the corrected instant (they differ only across a DST change).
  let t = wall - offsetMinutes(new Date(wall), tz) * 60000;
  t = wall - offsetMinutes(new Date(t), tz) * 60000;
  return t;
}

/** What a countdown with no date counts to: the next New Year where it is. */
export const newYear = (now: Parts) => `${now.y + 1}-01-01`;

/** Whole calendar days from `a` to `b` (both wall dates). */
export const dayGap = (a: Parts, b: Parts) =>
  Math.round((Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d)) / DAY);

export interface Part {
  v: string;
  /** Unit, singular when v is 1. */
  u: string;
}

const two = (n: number) => String(n).padStart(2, '0');
const unit = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * A duration as the numbers a countdown shows. `auto` drops leading units that
 * are zero; `hours` never shows days; `days` is the calendar-day gap.
 */
export function durationParts(ms: number, units: string, seconds: boolean, days?: number): Part[] {
  const s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (units === 'days') {
    const n = days ?? d;
    return [{ v: String(n), u: unit(n, 'day', 'days') }];
  }
  const out: Part[] = [];
  const hours = units === 'hours' ? Math.floor(s / 3600) : h;
  if (units !== 'hours' && d) out.push({ v: String(d), u: unit(d, 'day', 'days') });
  if (out.length || hours || units === 'hours') out.push({ v: out.length ? two(hours) : String(hours), u: unit(hours, 'hour', 'hours') });
  out.push({ v: out.length ? two(m) : String(m), u: 'min' });
  if (seconds) out.push({ v: two(sec), u: 'sec' });
  return out;
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

export interface CalDay {
  y: number;
  mo: number;
  d: number;
  /** In the month being shown. */
  in: boolean;
  /** 0 = Sunday */
  wd: number;
}

/** Weeks of a month, each 7 days starting on `first` (0 = Sunday, 1 = Monday), with ISO week numbers. */
export function monthGrid(y: number, mo: number, first: 0 | 1): { week: number; days: CalDay[] }[] {
  const start = new Date(Date.UTC(y, mo - 1, 1));
  const lead = (start.getUTCDay() - first + 7) % 7;
  const out: { week: number; days: CalDay[] }[] = [];
  let t = start.getTime() - lead * DAY;
  const end = Date.UTC(y, mo, 1);
  while (t < end) {
    const days: CalDay[] = [];
    for (let i = 0; i < 7; i++, t += DAY) {
      const x = new Date(t);
      days.push({ y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate(), in: x.getUTCMonth() === mo - 1, wd: x.getUTCDay() });
    }
    // The ISO week is the one its Thursday falls in.
    const thu = days.find((x) => x.wd === 4)!;
    out.push({ week: isoWeek(thu.y, thu.mo, thu.d), days });
  }
  return out;
}

/** Monday or Sunday, as the locale would start its week when the design says auto. */
export function weekStartOf(choice: string, locale?: string): 0 | 1 {
  if (choice === 'monday') return 1;
  if (choice === 'sunday') return 0;
  try {
    const l = new Intl.Locale(locale ?? navigator.language) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const first = (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay;
    if (first) return first === 7 ? 0 : 1;
  } catch {}
  return /-(US|CA|JP|BR|MX|PH|IL|KR|TW|HK|IN|ZA)\b/i.test(locale ?? (typeof navigator === 'object' ? navigator.language : '')) ? 0 : 1;
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export interface Block {
  /** Minutes after midnight. */
  from: number;
  to: number;
  label: string;
}

const clock = (s: string) => {
  const [h, m = '0'] = s.split(/[:.h]/);
  return Number(h) * 60 + Number(m || 0);
};

/**
 * Blocks written one per line or comma-separated: "9-12 Focus", "13:30–17:00
 * Meetings", "7.30-8 Run". A block that runs past midnight ends at midnight.
 */
export function parseBlocks(text: string): Block[] {
  const out: Block[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const m = raw.trim().match(/^(\d{1,2}(?:[:.h]\d{2})?)\s*[-–—to]+\s*(\d{1,2}(?:[:.h]\d{2})?)\s*(.*)$/i);
    if (!m) continue;
    const from = clock(m[1]), to = clock(m[2]);
    if (from > 1440 || to > 1440) continue;
    out.push({ from, to: to <= from ? 1440 : to, label: m[3].trim().slice(0, 30) });
  }
  return out.slice(0, 12);
}

/**
 * When the sun is up on the wall-clock day of `now` in `tz`, as minutes after
 * midnight, found by stepping through the day. Empty in polar night, the whole
 * day in midnight sun.
 */
export function daylightSpans(now: Date, tz: string | undefined, lat: number, lon: number): [number, number][] {
  const p = parts(now, tz);
  const midnight = zonedTime(`${p.y}-${two(p.mo)}-${two(p.d)}`, tz);
  const up = (min: number) => solarElevation(new Date(midnight + min * 60000), lat, lon) > -0.833;
  const out: [number, number][] = [];
  let start = up(0) ? 0 : -1;
  for (let min = 10; min <= 1440; min += 10) {
    const now = up(min);
    if (now && start < 0) start = refine(up, min - 10, min);
    if (!now && start >= 0) {
      out.push([start, refine((x) => !up(x), min - 10, min)]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, 1440]);
  return out;
}

/** The first minute in (a, b] where `f` turns true. */
function refine(f: (min: number) => boolean, a: number, b: number): number {
  while (b - a > 1) {
    const mid = (a + b) >> 1;
    if (f(mid)) b = mid;
    else a = mid;
  }
  return b;
}

/** Where a zone is on the map: its own coordinates, or a city in the same time zone. */
export function placeOf(zone: Zone, tz: string | undefined): Required<Place> | undefined {
  const z = zone as Place;
  if (typeof z === 'object' && z.lat !== undefined) return z as Required<Place>;
  const zoneName = tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return CITIES.find((c) => c.tz === zoneName && c.lat !== undefined) as Required<Place> | undefined;
}
