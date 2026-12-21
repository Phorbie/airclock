/**
 * Calendar files (.ics, iCalendar): the events that touch a window of time,
 * repeating events worked out in their own time zone (a 9:00 weekly meeting
 * stays at 9:00 across a clock change), with exceptions, moved instances and
 * cancellations. Runs in the Worker behind /api/events, and in tests.
 *
 * Covered: DTSTART/DTEND/DURATION with TZID (IANA, Windows names, prefixed
 * ids), UTC, floating and all-day values; RRULE with FREQ DAILY to YEARLY,
 * INTERVAL, COUNT, UNTIL, BYDAY (with ordinals), BYMONTHDAY, BYMONTH,
 * BYSETPOS and WKST; EXDATE; RDATE; RECURRENCE-ID; STATUS:CANCELLED.
 * Not covered (rare in shared calendars): BYYEARDAY, BYWEEKNO, BYHOUR and
 * finer rules, which are read as a single event.
 */

/** An event as the clock shows it: timed ones in epoch ms, all-day ones as dates (end exclusive). */
export type CalEvent =
  | { allDay: false; start: number; end: number; title: string; location?: string }
  | { allDay: true; start: string; end: string; title: string; location?: string };

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** A wall time in a zone (floating when tz is empty), or a date. */
interface Stamp {
  y: number;
  m: number; // 1-12
  d: number;
  hh: number;
  mm: number;
  ss: number;
  date: boolean;
  utc: boolean;
  tz: string;
}

interface VEvent {
  uid: string;
  start: Stamp;
  /** Length in ms for timed events, in days for all-day ones. */
  length: number;
  title: string;
  location?: string;
  rrule?: Record<string, string>;
  exdates: Stamp[];
  rdates: Stamp[];
  recurrenceId?: Stamp;
  cancelled: boolean;
}

const DAY = 86_400_000;

// ---- Lines and properties ---------------------------------------------------

function unfold(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line: string): Prop | null {
  let i = 0;
  let quoted = false;
  // The name and parameters end at the first colon outside quotes.
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ':' && !quoted) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const parts = head.match(/("[^"]*"|[^;])+/g) ?? [];
  const name = (parts.shift() ?? '').toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name, params, value };
}

const unescape = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

// ---- Time zones -------------------------------------------------------------

const WINDOWS: Record<string, string> = {
  'Dateline Standard Time': 'Etc/GMT+12',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
  'Alaskan Standard Time': 'America/Anchorage',
  'Pacific Standard Time': 'America/Los_Angeles',
  'US Mountain Standard Time': 'America/Phoenix',
  'Mountain Standard Time': 'America/Denver',
  'Central Standard Time': 'America/Chicago',
  'Central Standard Time (Mexico)': 'America/Mexico_City',
  'Canada Central Standard Time': 'America/Regina',
  'Eastern Standard Time': 'America/New_York',
  'US Eastern Standard Time': 'America/Indianapolis',
  'SA Pacific Standard Time': 'America/Bogota',
  'Atlantic Standard Time': 'America/Halifax',
  'Newfoundland Standard Time': 'America/St_Johns',
  'E. South America Standard Time': 'America/Sao_Paulo',
  'Argentina Standard Time': 'America/Buenos_Aires',
  'UTC': 'UTC',
  'Coordinated Universal Time': 'UTC',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'Romance Standard Time': 'Europe/Paris',
  'GTB Standard Time': 'Europe/Bucharest',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'FLE Standard Time': 'Europe/Kiev',
  'Israel Standard Time': 'Asia/Jerusalem',
  'South Africa Standard Time': 'Africa/Johannesburg',
  'Egypt Standard Time': 'Africa/Cairo',
  'Turkey Standard Time': 'Europe/Istanbul',
  'Russian Standard Time': 'Europe/Moscow',
  'Arabian Standard Time': 'Asia/Dubai',
  'Arab Standard Time': 'Asia/Riyadh',
  'Iran Standard Time': 'Asia/Tehran',
  'Pakistan Standard Time': 'Asia/Karachi',
  'India Standard Time': 'Asia/Kolkata',
  'Nepal Standard Time': 'Asia/Katmandu',
  'Bangladesh Standard Time': 'Asia/Dhaka',
  'SE Asia Standard Time': 'Asia/Bangkok',
  'China Standard Time': 'Asia/Shanghai',
  'Singapore Standard Time': 'Asia/Singapore',
  'Taipei Standard Time': 'Asia/Taipei',
  'W. Australia Standard Time': 'Australia/Perth',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul',
  'Cen. Australia Standard Time': 'Australia/Adelaide',
  'AUS Central Standard Time': 'Australia/Darwin',
  'E. Australia Standard Time': 'Australia/Brisbane',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'Tasmania Standard Time': 'Australia/Hobart',
  'New Zealand Standard Time': 'Pacific/Auckland',
};

const zoneOk = new Map<string, boolean>();
function validZone(tz: string): boolean {
  let ok = zoneOk.get(tz);
  if (ok === undefined) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      ok = true;
    } catch {
      ok = false;
    }
    zoneOk.set(tz, ok);
  }
  return ok;
}

/** An IANA zone for a TZID as calendars write it, or '' when there is none to be had. */
export function zoneOf(tzid: string | undefined): string {
  if (!tzid) return '';
  const id = tzid.trim();
  if (WINDOWS[id]) return WINDOWS[id];
  if (validZone(id)) return id;
  // "/mozilla.org/20050126_1/America/New_York", "(UTC-05:00) Eastern Time" and the like.
  const tail = id.match(/([A-Za-z]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?)$/)?.[1];
  if (tail && validZone(tail)) return tail;
  for (const [win, iana] of Object.entries(WINDOWS)) if (id.includes(win)) return iana;
  return '';
}

const formatters = new Map<string, Intl.DateTimeFormat>();
// Intl is slow, and offsets change rarely: look them up once a day per zone,
// and by the quarter hour (when clocks change, at the earliest) only on a day they change.
const offsets = new Map<string, number>();
/** The zone's offset from UTC at an instant, in ms. */
function offsetAt(t: number, tz: string): number {
  if (tz === 'UTC') return 0;
  const day = Math.floor(t / DAY);
  const a = lookup(day * DAY, tz);
  return a === lookup((day + 1) * DAY, tz) ? a : lookup(Math.floor(t / 900_000) * 900_000, tz);
}
function lookup(at: number, tz: string): number {
  const key = tz + '|' + at;
  const known = offsets.get(key);
  if (known !== undefined) return known;
  if (offsets.size > 20_000) offsets.clear();
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(at))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const off = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - at;
  offsets.set(key, off);
  return off;
}

/** The instant of a wall time in a zone. A time skipped by a clock change moves forward with it. */
export function wallToUtc(y: number, m: number, d: number, hh: number, mm: number, ss: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, hh, mm, ss);
  const first = guess - offsetAt(guess, tz);
  const second = guess - offsetAt(first, tz);
  return Math.max(first, second);
}

// ---- Dates and stamps -------------------------------------------------------

function parseStamp(value: string, params: Record<string, string>, fallbackTz: string): Stamp | null {
  const m = value.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const date = !m[4] || params.VALUE === 'DATE';
  const utc = !!m[7];
  const tz = date ? '' : utc ? 'UTC' : zoneOf(params.TZID) || fallbackTz;
  return { y: +m[1], m: +m[2], d: +m[3], hh: date ? 0 : +m[4], mm: date ? 0 : +m[5], ss: date ? 0 : +(m[6] ?? 0), date, utc, tz };
}

/** Days since 1970-01-01 for a calendar date. */
const dayNum = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
function fromDayNum(n: number): { y: number; m: number; d: number } {
  const t = new Date(n * DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const weekday = (n: number) => (n + 4) % 7; // 1970-01-01 was a Thursday; 0 = Sunday
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (n: number) => {
  const { y, m, d } = fromDayNum(n);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** The instant a stamp starts (all-day ones at midnight in `tz`). */
function instant(s: Stamp, tz: string): number {
  return wallToUtc(s.y, s.m, s.d, s.hh, s.mm, s.ss, s.date ? tz : s.tz || tz);
}
/** A key for matching instances: the day for all-day events, else the instant. */
const keyOf = (s: Stamp, tz: string) => (s.date ? 'd' + dayNum(s.y, s.m, s.d) : 't' + instant(s, tz));

function parseDuration(v: string): number {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const ms = (+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * DAY + (+(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000;
  return m[1] === '-' ? -ms : ms;
}

// ---- Reading a calendar -----------------------------------------------------

const WANTED = new Set([
  'BEGIN', 'END', 'X-WR-CALNAME', 'X-WR-TIMEZONE', 'UID', 'DTSTART', 'DTEND', 'DURATION', 'SUMMARY', 'LOCATION',
  'RRULE', 'EXDATE', 'RDATE', 'RECURRENCE-ID', 'STATUS',
]);

function readEvents(text: string, viewerTz: string): { name?: string; events: VEvent[] } {
  let name: string | undefined;
  let calTz = '';
  const events: VEvent[] = [];
  const stack: string[] = [];
  let props: Prop[] = [];
  for (const line of unfold(text)) {
    // Only a few properties matter; attendees, descriptions and the rest are skipped unread.
    const cut = line.search(/[;:]/);
    if (cut < 0 || !WANTED.has(line.slice(0, cut).toUpperCase())) continue;
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN') {
      stack.push(p.value.toUpperCase());
      if (p.value.toUpperCase() === 'VEVENT') props = [];
      continue;
    }
    if (p.name === 'END') {
      const what = stack.pop();
      if (what === 'VEVENT') {
        const e = toEvent(props, calTz || viewerTz);
        if (e) events.push(e);
      }
      continue;
    }
    const inside = stack[stack.length - 1];
    if (inside === 'VCALENDAR') {
      if (p.name === 'X-WR-CALNAME') name = unescape(p.value).trim();
      else if (p.name === 'X-WR-TIMEZONE') calTz = zoneOf(p.value);
    } else if (inside === 'VEVENT') props.push(p);
  }
  return { name, events };
}

function toEvent(props: Prop[], fallbackTz: string): VEvent | null {
  const get = (n: string) => props.find((p) => p.name === n);
  const dt = get('DTSTART');
  const start = dt && parseStamp(dt.value, dt.params, fallbackTz);
  if (!start) return null;
  let length = start.date ? 1 : 0;
  const end = get('DTEND');
  const dur = get('DURATION');
  if (end) {
    const e = parseStamp(end.value, end.params, fallbackTz);
    const wall = (x: Stamp) => Date.UTC(x.y, x.m - 1, x.d, x.hh, x.mm, x.ss);
    if (e)
      length = start.date
        ? Math.max(1, dayNum(e.y, e.m, e.d) - dayNum(start.y, start.m, start.d))
        : // In one zone, the wall times differ by the length (a clock change inside an event is ignored).
          e.tz === start.tz
          ? wall(e) - wall(start)
          : instant(e, fallbackTz) - instant(start, fallbackTz);
  } else if (dur) {
    const ms = parseDuration(dur.value);
    length = start.date ? Math.max(1, Math.round(ms / DAY)) : ms;
  }
  const stamps = (n: string) =>
    props
      .filter((p) => p.name === n)
      .flatMap((p) => p.value.split(',').map((v) => parseStamp(v, p.params, fallbackTz)))
      .filter((s): s is Stamp => !!s && !(s as Stamp & { period?: true }).period);
  const rr = get('RRULE');
  const rid = get('RECURRENCE-ID');
  return {
    uid: get('UID')?.value ?? '',
    start,
    length: Math.max(0, length),
    title: unescape(get('SUMMARY')?.value ?? '').trim() || 'Busy',
    location: unescape(get('LOCATION')?.value ?? '').trim() || undefined,
    rrule: rr ? Object.fromEntries(rr.value.split(';').map((kv) => kv.split('=') as [string, string]).map(([k, v]) => [k.toUpperCase(), v ?? ''])) : undefined,
    exdates: stamps('EXDATE'),
    rdates: stamps('RDATE'),
    recurrenceId: rid ? parseStamp(rid.value, rid.params, fallbackTz) ?? undefined : undefined,
    cancelled: (get('STATUS')?.value ?? '').toUpperCase() === 'CANCELLED',
  };
}

// ---- Repeating events -------------------------------------------------------

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const nums = (v: string | undefined) => (v ? v.split(',').map(Number).filter((n) => Number.isFinite(n) && n !== 0) : []);

/**
 * The days (as day numbers) an RRULE puts the event on, from its start to
 * COUNT, UNTIL or the day `lastDay`. Without COUNT the rule starts near
 * `firstDay`, so an old weekly meeting costs only the weeks in view.
 */
function* occurrences(e: VEvent, firstDay: number, lastDay: number, tz: string): Generator<number> {
  const r = e.rrule!;
  const freq = r.FREQ;
  const interval = Math.max(1, Number(r.INTERVAL) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? parseStamp(r.UNTIL, {}, e.start.tz || tz) : null;
  const untilAt = until && !until.date ? instant(until, tz) : Infinity;
  const untilDay = until ? dayNum(until.y, until.m, until.d) : Infinity;
  const months = nums(r.BYMONTH);
  const monthDays = nums(r.BYMONTHDAY);
  const setPos = nums(r.BYSETPOS);
  const byDay = (r.BYDAY ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase().match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ n: m[1] ? Number(m[1]) : 0, wd: DAYS.indexOf(m[2]) }));
  const wkst = Math.max(0, DAYS.indexOf((r.WKST ?? 'MO').toUpperCase()));
  const s = e.start;
  const first = dayNum(s.y, s.m, s.d);
  const startWd = weekday(first);

  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) {
    yield first;
    return;
  }

  const inMonth = (y: number, m: number): number[] => {
    const len = daysIn(y, m);
    const base = dayNum(y, m, 1);
    let days: number[];
    if (byDay.length) {
      days = [];
      for (const { n, wd } of byDay) {
        const all: number[] = [];
        for (let d = 0; d < len; d++) if (weekday(base + d) === wd) all.push(base + d);
        if (!n) days.push(...all);
        else {
          const pick = n > 0 ? all[n - 1] : all[all.length + n];
          if (pick !== undefined) days.push(pick);
        }
      }
      if (monthDays.length) {
        const want = new Set(monthDays.map((md) => base + (md > 0 ? md - 1 : len + md)));
        days = days.filter((d) => want.has(d));
      }
    } else if (monthDays.length) {
      days = monthDays.map((md) => (md > 0 ? md : len + md + 1)).filter((md) => md >= 1 && md <= len).map((md) => base + md - 1);
    } else days = s.d <= len ? [base + s.d - 1] : [];
    return days;
  };

  // Without COUNT nothing before the window matters: skip whole periods.
  let k0 = 0;
  if (!Number.isFinite(count) && firstDay - 40 > first) {
    const gap = firstDay - 40 - first;
    k0 = Math.max(0, Math.floor(
      freq === 'DAILY' ? gap / interval : freq === 'WEEKLY' ? gap / 7 / interval : freq === 'MONTHLY' ? gap / 31 / interval : gap / 366 / interval,
    ));
  }
  let made = 0;
  for (let k = k0; k < k0 + 20_000; k++) {
    let candidates: number[] = [];
    if (freq === 'DAILY') {
      const d = first + k * interval;
      const { y, m, d: dd } = fromDayNum(d);
      if (months.length && !months.includes(m)) continue;
      if (monthDays.length && !monthDays.some((md) => (md > 0 ? md === dd : daysIn(y, m) + md + 1 === dd))) continue;
      if (byDay.length && !byDay.some((b) => b.wd === weekday(d))) continue;
      candidates = [d];
    } else if (freq === 'WEEKLY') {
      const weekStart = first - ((startWd - wkst + 7) % 7) + k * interval * 7;
      const wds = byDay.length ? byDay.map((b) => b.wd) : [startWd];
      candidates = wds.map((wd) => weekStart + ((wd - wkst + 7) % 7)).filter((d) => !months.length || months.includes(fromDayNum(d).m));
    } else if (freq === 'MONTHLY') {
      const total = s.m - 1 + k * interval;
      const y = s.y + Math.floor(total / 12);
      const m = (total % 12) + 1;
      if (months.length && !months.includes(m)) continue;
      candidates = inMonth(y, m);
    } else {
      const y = s.y + k * interval;
      for (const m of months.length ? months : [s.m]) {
        if (byDay.length || monthDays.length) candidates.push(...inMonth(y, m));
        else if (s.d <= daysIn(y, m)) candidates.push(dayNum(y, m, s.d));
      }
    }
    candidates = [...new Set(candidates)].sort((a, b) => a - b);
    if (setPos.length) candidates = setPos.map((p) => candidates[p > 0 ? p - 1 : candidates.length + p]).filter((d) => d !== undefined).sort((a, b) => a - b);
    for (const d of candidates) {
      if (d < first) continue;
      // UNTIL by the day, and by the instant only on its day (or either side of it, across zones).
      if (d > untilDay + 1) return;
      if (Number.isFinite(untilAt) && d >= untilDay - 1 && wallToUtc(...ymd(d), s.hh, s.mm, s.ss, s.tz || tz) > untilAt) return;
      if (made++ >= count) return;
      if (d > lastDay) return;
      yield d;
    }
  }
}

const ymd = (n: number): [number, number, number] => {
  const { y, m, d } = fromDayNum(n);
  return [y, m, d];
};
const dayStart = (n: number, tz: string) => wallToUtc(...ymd(n), 0, 0, 0, tz);

// ---- The window -------------------------------------------------------------

/**
 * Events that overlap [from, to), soonest first, at most `max`. `tz` is the
 * viewer's zone: all-day events and floating times are placed in it.
 */
export function eventsBetween(text: string, from: number, to: number, tz: string, max = 100): { name?: string; events: CalEvent[] } {
  const zone = zoneOf(tz) || 'UTC';
  const { name, events } = readEvents(text, zone);
  const out: CalEvent[] = [];
  const moved = new Map<string, Set<string>>();
  for (const e of events) {
    if (!e.recurrenceId) continue;
    if (!moved.has(e.uid)) moved.set(e.uid, new Set());
    moved.get(e.uid)!.add(keyOf(e.recurrenceId, zone));
  }
  const push = (e: VEvent, day: number) => {
    if (e.start.date) {
      const startAt = dayStart(day, zone);
      const endAt = dayStart(day + e.length, zone);
      if (endAt > from && startAt < to) out.push({ allDay: true, start: iso(day), end: iso(day + e.length), title: e.title, location: e.location });
    } else {
      const startAt = wallToUtc(...ymd(day), e.start.hh, e.start.mm, e.start.ss, e.start.tz || zone);
      const endAt = startAt + e.length;
      if ((endAt > from || (e.length === 0 && startAt >= from)) && startAt < to) out.push({ allDay: false, start: startAt, end: endAt, title: e.title, location: e.location });
    }
  };
  const fromDay = Math.floor(from / DAY);
  const toDay = Math.floor(to / DAY);
  for (const e of events) {
    const startDay = dayNum(e.start.y, e.start.m, e.start.d);
    if (e.recurrenceId || !e.rrule) {
      // By the day first: most of a calendar is long past.
      const spanDays = e.start.date ? e.length : Math.ceil(e.length / DAY);
      if (!e.cancelled && startDay <= toDay + 2 && startDay + spanDays >= fromDay - 2) push(e, startDay);
      if (e.recurrenceId || !e.rdates.length) continue;
    }
    if (e.cancelled) continue;
    const skip = new Set(e.exdates.map((x) => keyOf(x, zone)));
    const over = moved.get(e.uid);
    // A day either side of the window: zones and long events reach across.
    const firstDay = Math.floor(from / DAY) - 2 - Math.ceil(e.length / (e.start.date ? 1 : DAY));
    const lastDay = Math.floor(to / DAY) + 2;
    const days = e.rrule ? occurrences(e, firstDay, lastDay, zone) : [];
    const extra = e.rdates.map((r) => dayNum(r.y, r.m, r.d));
    for (const day of [...days, ...extra]) {
      if (day < firstDay || day > lastDay) continue;
      const s: Stamp = { ...e.start, ...Object.fromEntries(['y', 'm', 'd'].map((k, i) => [k, ymd(day)[i]])) } as Stamp;
      const key = keyOf(s, zone);
      if (skip.has(key) || over?.has(key)) continue;
      push(e, day);
    }
  }
  const at = (c: CalEvent) => (c.allDay ? dayStart(dayNum(...(c.start.split('-').map(Number) as [number, number, number])), zone) : c.start);
  out.sort((a, b) => at(a) - at(b) || Number(b.allDay) - Number(a.allDay));
  return { name, events: out.slice(0, max) };
}
