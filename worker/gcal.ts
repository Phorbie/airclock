// Google Calendar's answers, read into the Events widget's own shape. No Worker
// imports here, so the tests can load it.

import { wallToUtc, zoneOf, type CalEvent } from '../src/lib/ics';

/** The one Google permission calendars ask for: read events and the calendar list. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';

/** Whether Google's token answer includes reading calendars (people can untick it on Google's screen). */
export const hasCalendarScope = (scope: unknown) => typeof scope === 'string' && scope.split(/\s+/).includes(CALENDAR_SCOPE);

interface GoogleWhen {
  date?: string;
  dateTime?: string;
}
export interface GoogleEvent {
  status?: string;
  summary?: string;
  location?: string;
  start?: GoogleWhen;
  end?: GoogleWhen;
  attendees?: { self?: boolean; responseStatus?: string }[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** One Google event as the widget shows it, or null for cancelled, declined or unreadable ones. */
export function fromGoogle(e: GoogleEvent): CalEvent | null {
  if (e.status === 'cancelled') return null;
  if (e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null;
  const title = (e.summary ?? '').trim().slice(0, 200) || 'Busy';
  const location = e.location?.trim().slice(0, 200) || undefined;
  const s = e.start ?? {}, f = e.end ?? {};
  if (s.date && DATE.test(s.date)) {
    const end = f.date && DATE.test(f.date) && f.date > s.date ? f.date : nextDay(s.date);
    return { allDay: true, start: s.date, end, title, ...(location ? { location } : {}) };
  }
  const start = Date.parse(s.dateTime ?? '');
  if (!Number.isFinite(start)) return null;
  const endAt = Date.parse(f.dateTime ?? '');
  return { allDay: false, start, end: Number.isFinite(endAt) && endAt >= start ? endAt : start, title, ...(location ? { location } : {}) };
}

function nextDay(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * Events from several calendars as one list: those still to come or under way
 * after `from`, in order (an all-day event at the start of its day, before timed
 * ones), at most `max`. The same event in two calendars (an invitation, say)
 * shows once.
 */
export function merge(lists: CalEvent[][], from: number, tz: string, max: number): CalEvent[] {
  const zone = zoneOf(tz) || 'UTC';
  const at = (c: CalEvent) => {
    if (!c.allDay) return c.start;
    const [y, m, d] = c.start.split('-').map(Number);
    return wallToUtc(y, m, d, 0, 0, 0, zone);
  };
  const seen = new Set<string>();
  const out: CalEvent[] = [];
  for (const e of lists.flat()) {
    const key = `${e.allDay}|${e.start}|${e.end}|${e.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  out.sort((a, b) => at(a) - at(b) || Number(b.allDay) - Number(a.allDay));
  return out.filter((e) => e.allDay || e.end > from || e.start >= from).slice(0, max);
}

/** A time zone name Intl knows, or UTC. */
export function safeZone(tz: string | null): string {
  if (!tz || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}
