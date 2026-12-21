/**
 * Live values a text widget can hold, written in braces, as in
 * "{greeting}, it is {weekday}". Each is worked out on the device, in the time
 * zone of the design's first clock. A word in braces that is not one of these
 * stays as written.
 */
import { daylightSpans, placeOf } from './days';
import { moonPhase } from './moon';
import { fmt, isoWeek, parts } from './time';
import type { Zone } from './schema';
import { marsTime, sidereal } from './space/times';

/** In the order the editor's Insert menu lists them. */
export const TOKENS: [string, string][] = [
  ['greeting', 'Greeting'],
  ['time', 'Time'],
  ['weekday', 'Weekday'],
  ['date', 'Date'],
  ['month', 'Month'],
  ['year', 'Year'],
  ['week', 'Week number'],
  ['daysleft', 'Days left this year'],
  ['season', 'Season'],
  ['sunrise', 'Sunrise'],
  ['sunset', 'Sunset'],
  ['daylight', 'Hours of daylight'],
  ['moon', 'Moon phase'],
  ['sol', 'Sol on Mars'],
  ['mars', 'Time on Mars'],
  ['sidereal', 'Sidereal time'],
];

export const hasTokens = (text: string) => /\{[a-z]+\}/.test(text);

const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn'];
/** Hours as a 24-hour "14:05", as Mars and star time are told. */
const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

export function fill(text: string, now: number, zone: Zone, tz: string | undefined, locale?: string): string {
  const date = new Date(now);
  const p = parts(date, tz);
  const f = (o: Intl.DateTimeFormatOptions) => fmt(locale, { ...o, timeZone: tz }).format(date);
  const at = placeOf(zone, tz);
  let sun: [number, number][] | undefined;
  const spans = () => (sun ??= at ? daylightSpans(date, tz, at.lat, at.lon) : []);
  const clock = (min: number) => {
    const d = new Date(Date.UTC(2000, 0, 1, Math.floor(min / 60), min % 60));
    return fmt(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(d);
  };
  const values: Record<string, () => string> = {
    greeting: () => (p.h < 5 ? 'Good night' : p.h < 12 ? 'Good morning' : p.h < 17 ? 'Good afternoon' : p.h < 22 ? 'Good evening' : 'Good night'),
    time: () => f({ hour: 'numeric', minute: '2-digit' }),
    weekday: () => f({ weekday: 'long' }),
    date: () => f({ month: 'long', day: 'numeric' }),
    month: () => f({ month: 'long' }),
    year: () => String(p.y),
    week: () => String(isoWeek(p.y, p.mo, p.d)),
    daysleft: () => String(Math.round((Date.UTC(p.y + 1, 0, 1) - Date.UTC(p.y, p.mo - 1, p.d)) / 86400000) - 1),
    // By the solstices and equinoxes (near enough the 21st), turned round south of the equator.
    season: () => {
      const q = Math.floor(((p.mo + (p.d >= 21 ? 0 : -1) + 12) % 12) / 3); // 0 from 21 Dec
      return SEASONS[(q + (at && at.lat < 0 ? 2 : 0)) % 4];
    },
    sunrise: () => (spans()[0] && spans()[0][0] > 0 ? clock(spans()[0][0]) : '–'),
    sunset: () => {
      const last = spans().at(-1);
      return last && last[1] < 1440 ? clock(last[1]) : '–';
    },
    daylight: () => {
      const m = spans().reduce((a, [s, e]) => a + e - s, 0);
      return `${Math.floor(m / 60)}\u00a0h ${m % 60}\u00a0min`;
    },
    moon: () => moonPhase(now).name,
    sol: () => Math.floor(marsTime(now).msd).toLocaleString(locale),
    mars: () => hhmm(marsTime(now).mtc),
    sidereal: () => hhmm(sidereal(now, at?.lon ?? -date.getTimezoneOffset() / 4)),
  };
  return text.replace(/\{([a-z]+)\}/g, (all, k: string) => values[k]?.() ?? all);
}
