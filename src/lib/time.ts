/**
 * Time-zone arithmetic and formatting.
 *
 * Every clock reads its numbers from `parts()`, which asks Intl once per zone
 * and caches the formatter. Digits are built here rather than by Intl so a
 * clock always shows Latin digits and never "24:00", whatever the locale.
 */
import type { Zone } from './schema';
import { zoneCity } from './cities';

const formatters = new Map<string, Intl.DateTimeFormat>();
export function fmt(locale: string | undefined, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = (locale ?? '') + JSON.stringify(opts);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, opts);
    formatters.set(key, f);
  }
  return f;
}

export interface Parts {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
  /** 0 = Sunday */
  wd: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Wall-clock fields of `date` in `tz` (local time when tz is undefined). */
export function parts(date: Date, tz?: string): Parts {
  const f = fmt('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    weekday: 'short',
  });
  const out = { y: 0, mo: 0, d: 0, h: 0, mi: 0, s: 0, wd: 0 };
  // Browsers before hourCycle (Chrome 73, Safari 13) ignore it and answer in 12-hour time,
  // and some of them call the AM/PM part 'dayperiod'.
  let half = '';
  for (const p of f.formatToParts(date)) {
    switch (p.type as string) {
      case 'dayPeriod':
      case 'dayperiod': half = p.value; break;
      case 'year': out.y = +p.value; break;
      case 'month': out.mo = +p.value; break;
      case 'day': out.d = +p.value; break;
      case 'hour': out.h = +p.value % 24; break;
      case 'minute': out.mi = +p.value; break;
      case 'second': out.s = +p.value; break;
      case 'weekday': out.wd = WEEKDAYS.indexOf(p.value); break;
    }
  }
  if (half) out.h = (out.h % 12) + (/p/i.test(half) ? 12 : 0);
  return out;
}

/**
 * The browser's own zone, looked up again at most once a minute: every clock
 * asks every second, and a new Intl.DateTimeFormat is slow on old TVs and iPads.
 */
let zone = '';
let zoneAt = -Infinity;
export function localZone(): string {
  const now = Date.now();
  if (Math.abs(now - zoneAt) > 60_000) {
    zone = new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    zoneAt = now;
  }
  return zone;
}

/** Minutes east of UTC for `tz` at `date`. */
export function offsetMinutes(date: Date, tz?: string): number {
  const p = parts(date, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Calendar-day difference between `tz` and local time: -1, 0 or +1 (rarely ±2). */
export function dayDiff(date: Date, tz: string | undefined): number {
  const a = parts(date, tz), b = parts(date);
  return Math.round((Date.UTC(a.y, a.mo - 1, a.d) - Date.UTC(b.y, b.mo - 1, b.d)) / 86400000);
}

// ---------------------------------------------------------------------------
// Hours
// ---------------------------------------------------------------------------

/** Whether `hours` ('auto' | '12' | '24') means a 12-hour clock for this locale. */
export function uses12h(hours: string, locale?: string): boolean {
  if (hours === '12') return true;
  if (hours === '24') return false;
  const o = fmt(locale, { hour: 'numeric' }).resolvedOptions();
  // Older browsers report only hour12.
  return o.hourCycle ? o.hourCycle === 'h12' || o.hourCycle === 'h11' : !!o.hour12;
}

const meridiems = new Map<string, [string, string]>();
/** The locale's words for AM and PM. */
export function meridiemNames(locale?: string): [string, string] {
  const key = locale ?? '';
  let m = meridiems.get(key);
  if (!m) {
    const f = fmt(locale, { hour: 'numeric', hourCycle: 'h12', timeZone: 'UTC' });
    const pick = (h: number) =>
      f.formatToParts(new Date(Date.UTC(2000, 0, 1, h))).find((p) => /^dayperiod$/i.test(p.type))?.value ??
      (h < 12 ? 'AM' : 'PM');
    m = [pick(9), pick(21)];
    meridiems.set(key, m);
  }
  return m;
}

export interface DigitalTime {
  hh: string;
  mm: string;
  ss: string;
  /** Empty in 24-hour mode. */
  ap: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function digital(p: Parts, opts: { h12: boolean; pad: boolean; locale?: string }): DigitalTime {
  let hh: string;
  let ap = '';
  if (opts.h12) {
    const h = p.h % 12 || 12;
    hh = opts.pad ? pad2(h) : String(h);
    ap = meridiemNames(opts.locale)[p.h < 12 ? 0 : 1];
  } else {
    hh = pad2(p.h);
  }
  return { hh, mm: pad2(p.mi), ss: pad2(p.s), ap };
}

/** Hand angles in degrees, with `ms` adding the fraction of the current second. */
export function angles(p: Parts, ms = 0) {
  const s = p.s + ms / 1000;
  const m = p.mi + s / 60;
  const h = (p.h % 12) + m / 60;
  return { hour: h * 30, minute: m * 6, second: s * 6 };
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

/** The IANA zone a design zone points at; undefined means the browser's zone. */
export function zoneTz(zone: Zone | undefined): string | undefined {
  return zone && typeof zone === 'object' ? zone.tz : undefined;
}

const CODE_LOCALES = ['en-US', 'en-GB', 'en-IN', 'en-AU', 'en-SG', 'en-HK', 'en-ZA', 'ja-JP', 'pt-BR'];
// Zones whose abbreviation no locale's CLDR data gives, but people use.
const CODE_FALLBACK: Record<string, string | [string, string]> = {
  'Asia/Shanghai': 'CST',
  'Asia/Taipei': 'CST',
  'Asia/Seoul': 'KST',
  'Asia/Kolkata': 'IST',
  'Asia/Dubai': 'GST',
  'Asia/Bangkok': 'ICT',
  'Asia/Ho_Chi_Minh': 'ICT',
  'Asia/Jakarta': 'WIB',
  'Asia/Manila': 'PHT',
  'Asia/Kuala_Lumpur': 'MYT',
  'Asia/Karachi': 'PKT',
  'Asia/Dhaka': 'BST',
  'Asia/Kathmandu': 'NPT',
  'Asia/Tehran': 'IRST',
  'Asia/Riyadh': 'AST',
  'Asia/Qatar': 'AST',
  'Europe/Moscow': 'MSK',
  'Europe/Istanbul': 'TRT',
  'Africa/Lagos': 'WAT',
  'Africa/Nairobi': 'EAT',
  'Africa/Addis_Ababa': 'EAT',
  'America/Sao_Paulo': 'BRT',
  'America/Argentina/Buenos_Aires': 'ART',
  'America/Bogota': 'COT',
  'America/Lima': 'PET',
  'America/Santiago': ['CLT', 'CLST'],
  'Pacific/Auckland': ['NZST', 'NZDT'],
  'America/St_Johns': ['NST', 'NDT'],
  'America/Havana': ['CST', 'CDT'],
  'America/Guayaquil': 'ECT',
  'America/Caracas': 'VET',
  'America/Montevideo': 'UYT',
  'Europe/Dublin': ['GMT', 'IST'],
  'Asia/Jerusalem': ['IST', 'IDT'],
  'Asia/Baku': 'AZT',
  'Asia/Tashkent': 'UZT',
  'Asia/Yangon': 'MMT',
  'Asia/Ulaanbaatar': 'ULAT',
  'Asia/Vladivostok': 'VLAT',
  'Pacific/Fiji': 'FJT',
  'Pacific/Guam': 'ChST',
};

function shortName(date: Date, tz: string, locale: string): string | undefined {
  return fmt(locale, { timeZone: tz, timeZoneName: 'short' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName')?.value;
}

/** "UTC+5:30", "UTC−8", "UTC". */
export function offsetLabel(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const sign = minutes > 0 ? '+' : '−';
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${h}${m ? ':' + pad2(m) : ''}`;
}

/** A zone abbreviation people recognise: EST, JST, IST, … or "UTC+9" when there is none. */
export function zoneCode(date: Date, tz: string): string {
  const fb = CODE_FALLBACK[tz];
  if (Array.isArray(fb)) {
    // [standard, daylight]: daylight when the offset is above the year's minimum.
    const y = parts(date, tz).y;
    const jan = offsetMinutes(new Date(Date.UTC(y, 0, 1)), tz);
    const jul = offsetMinutes(new Date(Date.UTC(y, 6, 1)), tz);
    return offsetMinutes(date, tz) > Math.min(jan, jul) ? fb[1] : fb[0];
  }
  for (const locale of CODE_LOCALES) {
    const n = shortName(date, tz, locale);
    if (!n) continue;
    // "GMT" alone is a real answer only at offset zero; locales print it for zones they lack names for.
    const zero = n === 'GMT' || n === 'UTC';
    if (zero ? offsetMinutes(date, tz) === 0 : /^[A-Z]{2,5}$/.test(n)) {
      return zero && (tz === 'UTC' || tz === 'Etc/UTC') ? 'UTC' : n;
    }
  }
  if (fb) return fb;
  return offsetLabel(offsetMinutes(date, tz));
}

/** The place name for a zone: its own name, else the city in the IANA id. */
export function zoneName(zone: Zone | undefined): string {
  if (zone && typeof zone === 'object') {
    if (zone.name) return zone.name;
    if (zone.tz) return zoneCity(zone.tz);
  }
  return zoneCity(localZone());
}

export type LabelStyle = 'auto' | 'city' | 'code' | 'offset' | 'none';

/**
 * The label a clock shows. `auto` labels a clock with its city when it is not
 * plain local time or when there are several clocks to tell apart.
 */
export function clockLabel(
  date: Date,
  zone: Zone,
  style: LabelStyle,
  custom: string,
  opts: { several: boolean },
): string {
  if (style === 'none') return '';
  if (custom) return custom;
  const tz = zoneTz(zone) ?? localZone();
  switch (style) {
    case 'auto':
      return zone === 'local' && !opts.several ? '' : zoneName(zone);
    case 'city':
      return zone === 'local' ? 'Local' : zoneName(zone);
    case 'code':
      return zoneCode(date, tz);
    case 'offset':
      return offsetLabel(offsetMinutes(date, tz));
  }
}

/** "+5h", "−3:30h"; empty when the zone matches local time. */
export function hoursFromLocal(date: Date, tz: string | undefined): string {
  const diff = offsetMinutes(date, tz) - offsetMinutes(date);
  if (!diff) return '';
  const sign = diff > 0 ? '+' : '−';
  const a = Math.abs(diff);
  const h = Math.floor(a / 60), m = a % 60;
  return `${sign}${h}${m ? ':' + pad2(m) : ''}h`;
}

/** "Tomorrow" / "Yesterday" in the page's language; empty on the same day. */
export function dayWord(diff: number, locale?: string): string {
  if (!diff) return '';
  try {
    const w = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(diff, 'day');
    return w.charAt(0).toLocaleUpperCase(locale) + w.slice(1);
  } catch {
    // Browsers before Intl.RelativeTimeFormat (Safari 14).
    return diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : diff > 0 ? `+${diff} days` : `${diff} days`;
  }
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const DATE_OPTS: Record<string, Intl.DateTimeFormatOptions> = {
  short: { month: 'numeric', day: 'numeric' },
  med: { weekday: 'short', month: 'short', day: 'numeric' },
  long: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
  weekday: { weekday: 'long' },
  daymonth: { day: 'numeric', month: 'long' },
};

export function formatDate(date: Date, tz: string | undefined, format: string, locale?: string): string {
  if (format === 'iso') {
    const p = parts(date, tz);
    return `${p.y}-${pad2(p.mo)}-${pad2(p.d)}`;
  }
  return fmt(locale, { timeZone: tz, ...(DATE_OPTS[format] ?? DATE_OPTS.med) }).format(date);
}

/** The pieces of a big date: a large day number with weekday and month beside it. */
export function bigDate(date: Date, tz: string | undefined, locale?: string) {
  const p = parts(date, tz);
  return {
    day: String(p.d),
    weekday: fmt(locale, { timeZone: tz, weekday: 'long' }).format(date),
    month: fmt(locale, { timeZone: tz, month: 'long' }).format(date),
  };
}

/** ISO 8601 week number. */
export function isoWeek(y: number, mo: number, d: number): number {
  const t = new Date(Date.UTC(y, mo - 1, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const start = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - start) / 86400000 + 1) / 7);
}

export function dayOfYear(y: number, mo: number, d: number): number {
  return Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}
