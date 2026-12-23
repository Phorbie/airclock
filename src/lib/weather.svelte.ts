/**
 * Weather from Open-Meteo (no key). Widgets asking for the same place share
 * one feed. The last reading is kept in localStorage so a reload shows it at
 * once, and a failed refresh keeps showing it, marked stale, for three hours.
 */
import type { Location, Place } from './schema';
import { CITIES, cityPlace } from './cities';
import { localZone } from './time';
import { fromAirClock } from './weather-source';

export type Status = 'loading' | 'ok' | 'stale' | 'error' | 'denied';

export interface Reading {
  temp: number;
  code: number;
  isDay: boolean;
  /** "07:12" in the place's own time, or null near the poles. */
  sunrise: string | null;
  sunset: string | null;
  fetched: number;
  /** Newer readings only: */
  feels?: number;
  /** The place's offset from UTC, seconds. */
  offset?: number;
  /** Wind at 10 m, km/h, and the direction it blows from, degrees. */
  wind?: number;
  windFrom?: number;
  /** The next 24 hours, as Open-Meteo sends them. A chance of rain can be null: no source had one. */
  hourly?: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; uv_index: number[] };
  /** Today and the next 7 days. */
  daily?: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] };
}

const REFRESH = 10 * 60_000;
const STALE_LIMIT = 3 * 60 * 60_000;
const RETRY = [60_000, 2 * 60_000, 5 * 60_000];
const API = 'https://api.open-meteo.com/v1/forecast';

/** Fahrenheit where people use it. */
export function defaultUnits(): 'c' | 'f' {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    return ['US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH'].includes(region ?? '') ? 'f' : 'c';
  } catch {
    return 'c';
  }
}

const store = {
  get(key: string): Reading | null {
    try {
      return JSON.parse(localStorage.getItem('ac:wx:' + key) ?? 'null');
    } catch {
      return null;
    }
  },
  set(key: string, r: Reading) {
    try {
      localStorage.setItem('ac:wx:' + key, JSON.stringify(r));
    } catch {}
  },
};

/** Coordinates for "auto": the browser's location, else the city of the device's time zone. */
async function locate(): Promise<{ place: Place; approx: boolean } | null> {
  const cached = (() => {
    try {
      return JSON.parse(localStorage.getItem('ac:geo') ?? 'null');
    } catch {
      return null;
    }
  })();
  if (cached && Date.now() - cached.at < 6 * 3600_000) return { place: cached.place, approx: false };
  const pos = await new Promise<GeolocationPosition | null>((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
      timeout: 10_000,
      maximumAge: 30 * 60_000,
    });
  });
  if (pos) {
    const place = {
      lat: Math.round(pos.coords.latitude * 100) / 100,
      lon: Math.round(pos.coords.longitude * 100) / 100,
    };
    try {
      localStorage.setItem('ac:geo', JSON.stringify({ place, at: Date.now() }));
    } catch {}
    return { place, approx: false };
  }
  const tz = localZone();
  const city = CITIES.find((c) => c.tz === tz && c.lat !== undefined);
  return city ? { place: cityPlace(city), approx: true } : null;
}

export class Feed {
  status = $state<Status>('loading');
  reading = $state<Reading | null>(null);
  /** Where the reading is for, when known: a city name. */
  name = $state('');
  /** True when "auto" fell back to the time zone's city. */
  approx = $state(false);
  /** Where the reading is for, once known. */
  place = $state<Place | null>(null);

  #key: string;
  #location: Location;
  #units: 'c' | 'f';
  #users = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #fails = 0;
  #place: Place | null = null;

  constructor(location: Location, units: 'c' | 'f') {
    this.#location = location;
    this.#units = units;
    this.#key = feedKey(location, units);
    const last = store.get(this.#key);
    if (last && Date.now() - last.fetched < STALE_LIMIT) {
      this.reading = last;
      this.status = Date.now() - last.fetched < REFRESH ? 'ok' : 'stale';
    }
    if (typeof location === 'object' && location.name) this.name = location.name;
  }

  get units() {
    return this.#units;
  }

  use(): () => void {
    if (this.#users++ === 0) {
      document.addEventListener('visibilitychange', this.#onVisible);
      addEventListener('online', this.#onVisible);
      this.#schedule(this.reading ? Math.max(0, this.reading.fetched + REFRESH - Date.now()) : 0);
    }
    return () => {
      if (--this.#users === 0) {
        clearTimeout(this.#timer);
        document.removeEventListener('visibilitychange', this.#onVisible);
        removeEventListener('online', this.#onVisible);
      }
    };
  }

  #onVisible = () => {
    if (!document.hidden && (!this.reading || Date.now() - this.reading.fetched > REFRESH)) this.#schedule(0);
  };

  #schedule(ms: number) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.refresh(), ms);
  }

  /** Ask for the location again (after a tap on the note); false if there still is none. */
  async retry(): Promise<boolean> {
    await this.refresh();
    return this.status !== 'denied';
  }

  async refresh() {
    if (!this.#place) {
      if (this.#location === 'auto') {
        const found = await locate();
        if (!found) {
          this.status = this.reading ? 'stale' : 'denied';
          return;
        }
        this.#place = found.place;
        this.approx = found.approx;
        if (found.place.name) this.name = found.place.name;
      } else this.#place = this.#location;
      this.place = this.#place;
    }
    const p = this.#place;
    // One richer request for every widget, whatever each shows. Ours needs the
    // place's time zone; Open-Meteo works it out.
    const url = fromAirClock()
      ? `/api/weather?lat=${p.lat}&lon=${p.lon}&tz=${encodeURIComponent(p.tz || localZone())}` + (this.#units === 'f' ? '&units=f' : '')
      : `${API}?latitude=${p.lat}&longitude=${p.lon}&timezone=auto&forecast_days=8&forecast_hours=24` +
      `&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m` +
      `&hourly=temperature_2m,precipitation_probability,uv_index` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset` +
      (this.#units === 'f' ? '&temperature_unit=fahrenheit' : '');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      const c = j.current ?? {};
      if (typeof c.temperature_2m !== 'number') throw new Error('no reading');
      const time = (s: unknown) => (typeof s === 'string' && s.includes('T') ? s.split('T')[1].slice(0, 5) : null);
      const r: Reading = {
        temp: Math.round(c.temperature_2m),
        code: Number(c.weather_code) || 0,
        isDay: c.is_day !== 0,
        sunrise: time(j.daily?.sunrise?.[0]),
        sunset: time(j.daily?.sunset?.[0]),
        fetched: Date.now(),
        feels: Math.round(c.apparent_temperature ?? c.temperature_2m),
        offset: j.utc_offset_seconds,
        wind: c.wind_speed_10m,
        windFrom: c.wind_direction_10m,
        hourly: j.hourly,
        daily: j.daily,
      };
      this.reading = r;
      this.status = 'ok';
      this.#fails = 0;
      store.set(this.#key, r);
      this.#schedule(REFRESH);
    } catch {
      const fresh = this.reading && Date.now() - this.reading.fetched < STALE_LIMIT;
      this.status = fresh ? 'stale' : 'error';
      this.#schedule(RETRY[this.#fails++] ?? REFRESH);
    }
  }
}

function feedKey(location: Location, units: string): string {
  return (location === 'auto' ? 'auto' : `${location.lat},${location.lon}`) + ':' + units;
}

const feeds = new Map<string, Feed>();

/** The shared feed for a place and units. */
export function feedFor(location: Location, units: 'auto' | 'c' | 'f'): Feed {
  const u = units === 'auto' ? defaultUnits() : units;
  const key = feedKey(location, u);
  let f = feeds.get(key);
  if (!f) {
    f = new Feed(location, u);
    feeds.set(key, f);
  }
  return f;
}
