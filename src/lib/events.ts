/**
 * The Events widget's data. A calendar file is fetched through the Worker
 * (/api/ics: most calendar servers don't let a web page read them, and it caches
 * them for five minutes), read on this device with lib/ics, and the coming events
 * kept in localStorage so a reloaded or offline screen still shows them.
 * Loaded only with an Events widget.
 */
import { eventsBetween, type CalEvent } from './ics';

export type { CalEvent };

export interface Feed {
  /** The calendar's own name (X-WR-CALNAME), when it has one. */
  name?: string;
  events: CalEvent[];
  /** When this was read, ms. */
  at: number;
}

const DAY = 86_400_000;
export const REFRESH = 15 * 60_000;

const key = (url: string, tz: string, days: number) => {
  let h = 5381;
  for (const c of `${url} ${tz} ${days}`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return `ac:ics:${h.toString(36)}`;
};

export function cached(url: string, tz: string, days: number): Feed | null {
  try {
    const f = JSON.parse(localStorage.getItem(key(url, tz, days)) ?? 'null') as Feed | null;
    return f && Array.isArray(f.events) ? f : null;
  } catch {
    return null;
  }
}

/** Fetches and reads the calendar: the events from now until `days` ahead. Throws a sentence to show. */
export async function load(url: string, tz: string, days: number): Promise<Feed> {
  let res: Response;
  try {
    res = await fetch(`/api/ics?url=${encodeURIComponent(url)}`);
  } catch {
    throw new Error('Offline');
  }
  const text = await res.text();
  if (!res.ok) throw new Error(res.status === 404 ? 'Calendars need airclock.net' : text.slice(0, 120) || `Error ${res.status}`);
  const now = Date.now();
  const { name, events } = eventsBetween(text, now, now + days * DAY, tz, 60);
  const feed: Feed = { name, events, at: now };
  try {
    localStorage.setItem(key(url, tz, days), JSON.stringify(feed));
  } catch {}
  return feed;
}

/** Still to come or under way at `now`. All-day dates are compared in the viewer's zone (`today` as YYYY-MM-DD). */
export const upcoming = (events: CalEvent[], now: number, today: string) =>
  events.filter((e) => (e.allDay ? e.end > today : e.end > now || (e.end === e.start && e.start >= now - 60_000)));

/** Shown until a calendar address is set: what the widget will look like. */
export function sample(now: number, today: string): Feed {
  const at = (days: number, h: number, m = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const date = (days: number) => {
    const [y, mo, d] = today.split('-').map(Number);
    return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
  };
  const soon = Math.max(at(0, new Date(now).getHours() + 1), at(0, 9));
  return {
    at: now,
    events: [
      { allDay: false, start: soon, end: soon + 3_600_000, title: 'Coffee with Sam', location: 'Corner café' },
      { allDay: false, start: at(1, 9, 30), end: at(1, 10, 30), title: 'Dentist', location: '12 Main St' },
      { allDay: true, start: date(2), end: date(4), title: 'Grandma visits' },
      { allDay: false, start: at(3, 18), end: at(3, 19), title: 'Choir practice' },
      { allDay: false, start: at(5, 19, 30), end: at(5, 22), title: 'Book club' },
    ],
  };
}
