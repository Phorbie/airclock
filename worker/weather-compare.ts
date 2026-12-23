// A week beside Open-Meteo. Every hour the Worker asks both for a set of cities
// in different climates and keeps what each said about now and tomorrow, so the
// stats page can show how far apart they are before screens switch over.

import { describeCode } from '../src/lib/wmo';
import type { Reading } from './weather-shape';

export const COMPARE_CITIES: { name: string; lat: number; lon: number; tz: string }[] = [
  { name: 'Oslo', lat: 59.91, lon: 10.75, tz: 'Europe/Oslo' },
  { name: 'London', lat: 51.51, lon: -0.13, tz: 'Europe/London' },
  { name: 'Madrid', lat: 40.42, lon: -3.7, tz: 'Europe/Madrid' },
  { name: 'New York', lat: 40.71, lon: -74.01, tz: 'America/New_York' },
  { name: 'Chicago', lat: 41.88, lon: -87.63, tz: 'America/Chicago' },
  { name: 'Denver', lat: 39.74, lon: -104.99, tz: 'America/Denver' },
  { name: 'Los Angeles', lat: 34.05, lon: -118.24, tz: 'America/Los_Angeles' },
  { name: 'Mexico City', lat: 19.43, lon: -99.13, tz: 'America/Mexico_City' },
  { name: 'São Paulo', lat: -23.55, lon: -46.63, tz: 'America/Sao_Paulo' },
  { name: 'Nairobi', lat: -1.29, lon: 36.82, tz: 'Africa/Nairobi' },
  { name: 'Dubai', lat: 25.2, lon: 55.27, tz: 'Asia/Dubai' },
  { name: 'Mumbai', lat: 19.08, lon: 72.88, tz: 'Asia/Kolkata' },
  { name: 'Singapore', lat: 1.35, lon: 103.82, tz: 'Asia/Singapore' },
  { name: 'Tokyo', lat: 35.68, lon: 139.69, tz: 'Asia/Tokyo' },
  { name: 'Sydney', lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' },
];

/** What one source said for one city in one hour. */
export interface Sample {
  hour: string;
  city: string;
  source: 'ours' | 'open-meteo';
  temp: number;
  code: number;
  feels: number;
  wind: number;
  /** Tomorrow's high, low, weather and chance of rain (-1 when there's none). */
  hi: number;
  lo: number;
  dayCode: number;
  chance: number;
}

/** The parts of a reading (ours, or Open-Meteo's own) that are compared. */
export function sampleOf(r: Pick<Reading, 'current' | 'daily'>, hour: string, city: string, source: Sample['source']): Sample | null {
  const d = r.daily;
  const c = r.current;
  if (!c || !d || d.time.length < 2 || typeof c.temperature_2m !== 'number') return null;
  return {
    hour, city, source,
    temp: c.temperature_2m,
    code: c.weather_code,
    feels: c.apparent_temperature,
    wind: c.wind_speed_10m,
    hi: d.temperature_2m_max[1],
    lo: d.temperature_2m_min[1],
    dayCode: d.weather_code[1],
    chance: d.precipitation_probability_max[1] ?? -1,
  };
}

/** Open-Meteo's forecast, asked for the same fields screens ask it for. */
export function openMeteoUrl(c: { lat: number; lon: number }, base = 'https://api.open-meteo.com/v1/forecast') {
  return (
    `${base}?latitude=${c.lat}&longitude=${c.lon}&timezone=auto&forecast_days=3` +
    '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  );
}

export interface CityCompare {
  city: string;
  /** Hours with both answers. */
  hours: number;
  /** Mean difference, ours minus Open-Meteo's (°C): how much warmer we say it is. */
  temp: number;
  /** Mean size of the difference, either way (°C). */
  tempAbs: number;
  feelsAbs: number;
  windAbs: number;
  /** Share of hours (0 to 1) whose icon (clear, cloud, rain…) is the same. */
  sameSky: number;
  hiAbs: number;
  loAbs: number;
  sameDay: number;
  /** -1 when no hour had a chance from both. */
  chanceAbs: number;
}

export interface Apart {
  hour: string;
  city: string;
  ours: { temp: number; sky: string };
  theirs: { temp: number; sky: string };
}

export interface CompareReport {
  since: string | null;
  cities: CityCompare[];
  all: CityCompare | null;
  /** The hours furthest apart: the biggest temperature gaps and skies that disagree most. */
  apart: Apart[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function sum(name: string, pairs: [Sample, Sample][]): CityCompare {
  const n = pairs.length || 1;
  const mean = (f: (a: Sample, b: Sample) => number) => pairs.reduce((s, [a, b]) => s + f(a, b), 0) / n;
  const icon = (code: number) => describeCode(code).icon;
  return {
    city: name,
    hours: pairs.length,
    temp: r1(mean((a, b) => a.temp - b.temp)),
    tempAbs: r1(mean((a, b) => Math.abs(a.temp - b.temp))),
    feelsAbs: r1(mean((a, b) => Math.abs(a.feels - b.feels))),
    windAbs: r1(mean((a, b) => Math.abs(a.wind - b.wind))),
    sameSky: r2(mean((a, b) => +(icon(a.code) === icon(b.code)))),
    hiAbs: r1(mean((a, b) => Math.abs(a.hi - b.hi))),
    loAbs: r1(mean((a, b) => Math.abs(a.lo - b.lo))),
    sameDay: r2(mean((a, b) => +(icon(a.dayCode) === icon(b.dayCode)))),
    chanceAbs: (() => {
      const both = pairs.filter(([a, b]) => a.chance >= 0 && b.chance >= 0);
      return both.length ? Math.round(both.reduce((s, [a, b]) => s + Math.abs(a.chance - b.chance), 0) / both.length) : -1;
    })(),
  };
}

/** Pairs up each hour's two answers per city and sums up how far apart they are. */
export function summarizeCompare(rows: Sample[]): CompareReport {
  const key = (s: Sample) => `${s.hour}|${s.city}`;
  const theirs = new Map(rows.filter((r) => r.source === 'open-meteo').map((r) => [key(r), r]));
  const pairs: [Sample, Sample][] = [];
  for (const r of rows) {
    if (r.source !== 'ours') continue;
    const t = theirs.get(key(r));
    if (t) pairs.push([r, t]);
  }
  const byCity = new Map<string, [Sample, Sample][]>();
  for (const p of pairs) byCity.set(p[0].city, [...(byCity.get(p[0].city) ?? []), p]);
  const order = COMPARE_CITIES.map((c) => c.name);
  const cities = [...byCity.entries()]
    .map(([name, ps]) => sum(name, ps))
    .sort((a, b) => (order.indexOf(a.city) + 1 || 99) - (order.indexOf(b.city) + 1 || 99));
  const sky = (code: number) => describeCode(code).text;
  const apart = pairs
    .map(([a, b]) => ({ p: [a, b] as const, gap: Math.abs(a.temp - b.temp) + (describeCode(a.code).icon === describeCode(b.code).icon ? 0 : 2) }))
    .sort((x, y) => y.gap - x.gap)
    .slice(0, 8)
    .map(({ p: [a, b] }) => ({ hour: a.hour, city: a.city, ours: { temp: a.temp, sky: sky(a.code) }, theirs: { temp: b.temp, sky: sky(b.code) } }));
  return {
    since: pairs.length ? pairs.reduce((m, [a]) => (a.hour < m ? a.hour : m), pairs[0][0].hour) : null,
    cities,
    all: pairs.length ? sum('All cities', pairs) : null,
    apart,
  };
}
