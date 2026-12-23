// Weather in one shape. Screens read the forecast the way Open-Meteo sends it
// (src/lib/weather.svelte.ts); this turns MET Norway's forecast and OpenWeather's
// current conditions and air into that same shape, so a screen can't tell which
// answered. Weather codes are WMO 4677's, as Open-Meteo uses them and as our
// icons and living backgrounds read them (src/lib/wmo.ts, src/lib/ambience.ts).
// Pure: weather.ts does the fetching.

import { solarElevation } from '../src/lib/sun';
import { offsetMinutes, parts } from '../src/lib/time';

// ---------------------------------------------------------------- MET Norway

/** One step of MET's locationforecast/2.0/complete timeseries. */
export interface MetStep {
  time: string;
  data: {
    instant: { details: Record<string, number | undefined> };
    next_1_hours?: MetPeriod;
    next_6_hours?: MetPeriod;
    next_12_hours?: MetPeriod;
  };
}
interface MetPeriod {
  summary?: { symbol_code?: string };
  details?: Record<string, number | undefined>;
}
export interface Met {
  properties: { timeseries: MetStep[] };
}

/**
 * MET's weather symbol ("lightrainshowers_day", "heavysnowandthunder") as a WMO
 * code. MET's two misspelled symbols (lightssleetshowersandthunder,
 * lightssnowshowersandthunder) read the same as the others.
 */
export function metToWmo(symbol: string): number | null {
  const s = symbol.replace(/_(day|night|polartwilight)$/, '');
  switch (s) {
    case 'clearsky': return 0;
    case 'fair': return 1;
    case 'partlycloudy': return 2;
    case 'cloudy': return 3;
    case 'fog': return 45;
  }
  if (s.endsWith('andthunder')) return 95;
  const m = s.match(/^(lights?|heavy)?(rain|sleet|snow)(showers)?$/);
  if (!m) return null;
  const level = !m[1] ? 1 : m[1].startsWith('light') ? 0 : 2;
  const showers = !!m[3];
  const codes: Record<string, [number, number, number]> = showers
    ? { rain: [80, 81, 82], sleet: [83, 83, 84], snow: [85, 85, 86] }
    : { rain: [61, 63, 65], sleet: [68, 69, 69], snow: [71, 73, 75] };
  return codes[m[2]][level];
}

/** Every symbol MET draws (its weathericon legend), without the day and night endings. */
export const MET_SYMBOLS = [
  'clearsky', 'cloudy', 'fair', 'fog', 'heavyrain', 'heavyrainandthunder', 'heavyrainshowers', 'heavyrainshowersandthunder',
  'heavysleet', 'heavysleetandthunder', 'heavysleetshowers', 'heavysleetshowersandthunder', 'heavysnow', 'heavysnowandthunder',
  'heavysnowshowers', 'heavysnowshowersandthunder', 'lightrain', 'lightrainandthunder', 'lightrainshowers',
  'lightrainshowersandthunder', 'lightsleet', 'lightsleetandthunder', 'lightsleetshowers', 'lightsnow', 'lightsnowandthunder',
  'lightsnowshowers', 'lightssleetshowersandthunder', 'lightssnowshowersandthunder', 'partlycloudy', 'rain', 'rainandthunder',
  'rainshowers', 'rainshowersandthunder', 'sleet', 'sleetandthunder', 'sleetshowers', 'sleetshowersandthunder', 'snow',
  'snowandthunder', 'snowshowers', 'snowshowersandthunder',
] as const;

// ---------------------------------------------------------------- OpenWeather

/** OpenWeather's /data/2.5/weather answer, the parts used. */
export interface OwCurrent {
  dt?: number;
  weather?: { id?: number }[];
  main?: { temp?: number; feels_like?: number; humidity?: number };
  wind?: { speed?: number; deg?: number };
}

/** OpenWeather's condition id (200 to 804) as a WMO code. */
export function owToWmo(id: number): number | null {
  const table: Record<number, number> = {
    300: 51, 301: 53, 302: 55, 310: 51, 311: 53, 312: 55, 313: 80, 314: 81, 321: 80,
    500: 61, 501: 63, 502: 65, 503: 65, 504: 65, 511: 66, 520: 80, 521: 81, 522: 82, 531: 81,
    600: 71, 601: 73, 602: 75, 611: 69, 612: 83, 613: 84, 615: 68, 616: 69, 620: 85, 621: 85, 622: 86,
    771: 3, 781: 95,
    800: 0, 801: 1, 802: 2, 803: 2, 804: 3,
  };
  if (id >= 200 && id < 300) return 95;
  // Mist, smoke, haze, dust, fog, sand and ash all look like fog from a window.
  if (id >= 700 && id < 770) return 45;
  return table[id] ?? null;
}

/** OpenWeather's 5 day / 3 hour forecast (/data/2.5/forecast), the part used: the chance of rain or snow. */
export interface OwForecast {
  /** dt (seconds) ends the three hours that pop (0 to 1) is for. */
  list?: { dt?: number; pop?: number }[];
}

/** Every condition id OpenWeather documents. */
export const OW_IDS = [
  200, 201, 202, 210, 211, 212, 221, 230, 231, 232, 300, 301, 302, 310, 311, 312, 313, 314, 321, 500, 501, 502, 503, 504,
  511, 520, 521, 522, 531, 600, 601, 602, 611, 612, 613, 615, 616, 620, 621, 622, 701, 711, 721, 731, 741, 751, 761, 762,
  771, 781, 800, 801, 802, 803, 804,
] as const;

// ---------------------------------------------------------------- air

/** Concentrations in µg/m³, as OpenWeather's /data/2.5/air_pollution gives them. */
export interface Pollutants {
  pm2_5?: number;
  pm10?: number;
  o3?: number;
  no2?: number;
  so2?: number;
  co?: number;
}

/** Index from a concentration, linear between breakpoints: c at bps[i] gives idx[i]. */
function scale(c: number | undefined, bps: number[], idx: number[]): number {
  if (c === undefined || !Number.isFinite(c) || c < 0) return 0;
  for (let i = 1; i < bps.length; i++) {
    if (c <= bps[i]) return idx[i - 1] + ((c - bps[i - 1]) / (bps[i] - bps[i - 1])) * (idx[i] - idx[i - 1]);
  }
  return idx[idx.length - 1];
}

// µg/m³ to ppb at 25 °C: 24.45 over the molar mass.
const PPB = { o3: 24.45 / 48.0, no2: 24.45 / 46.01, so2: 24.45 / 64.07, co: 24.45 / 28.01 };
const US = [0, 50, 100, 150, 200, 300, 500];

/**
 * The US EPA's AQI (0 to 500): the worst of PM2.5, PM10, ozone, NO2, SO2 and CO,
 * from current concentrations rather than the 1, 8 or 24-hour averages the EPA
 * uses, as forecast services do.
 */
export function usAqi(p: Pollutants): number {
  const each = [
    scale(p.pm2_5, [0, 9, 35.4, 55.4, 125.4, 225.4, 325.4], US),
    scale(p.pm10, [0, 54, 154, 254, 354, 424, 604], US),
    scale(p.o3 === undefined ? undefined : p.o3 * PPB.o3, [0, 54, 70, 85, 105, 200, 404], US),
    scale(p.no2 === undefined ? undefined : p.no2 * PPB.no2, [0, 53, 100, 360, 649, 1249, 2049], US),
    scale(p.so2 === undefined ? undefined : p.so2 * PPB.so2, [0, 35, 75, 185, 304, 604, 1004], US),
    scale(p.co === undefined ? undefined : (p.co / 1000) * PPB.co, [0, 4.4, 9.4, 12.4, 15.4, 30.4, 50.4], US),
  ];
  return Math.round(Math.max(...each));
}

const EU = [0, 20, 40, 60, 80, 100, 120];

/**
 * The European Environment Agency's index as Open-Meteo scales it: 0 to 20 good,
 * 20 to 40 fair, 40 to 60 moderate, 60 to 80 poor, 80 to 100 very poor, and over
 * 100 extremely poor. The worst of PM2.5, PM10, NO2, ozone and SO2.
 */
export function euAqi(p: Pollutants): number {
  const each = [
    scale(p.pm2_5, [0, 10, 20, 25, 50, 75, 800], EU),
    scale(p.pm10, [0, 20, 40, 50, 100, 150, 1200], EU),
    scale(p.no2, [0, 40, 90, 120, 230, 340, 1000], EU),
    scale(p.o3, [0, 50, 100, 130, 240, 380, 800], EU),
    scale(p.so2, [0, 100, 200, 350, 500, 750, 1250], EU),
  ];
  return Math.round(Math.max(...each));
}

// ---------------------------------------------------------------- the reading

/** How warm it feels (°C): the Australian apparent temperature, as Open-Meteo works it out. */
export function apparent(temp: number, humidity: number, windMs: number): number {
  const e = (humidity / 100) * 6.105 * Math.exp((17.27 * temp) / (237.7 + temp));
  return temp + 0.33 * e - 0.7 * windMs - 4;
}

export interface Where {
  lat: number;
  lon: number;
  /** The place's time zone, which local times are written in. */
  tz: string;
}

/** The reading screens use, as Open-Meteo's forecast endpoint sends it. */
export interface Reading {
  utc_offset_seconds: number;
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    is_day: 0 | 1;
    wind_speed_10m: number;
    wind_direction_10m: number;
  };
  /** A chance is null where no source gives one (MET gives it only in the Nordics). */
  hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; uv_index: number[] };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
    sunrise: string[];
    sunset: string[];
  };
  /** Which source gave "now". */
  now_from: 'openweather' | 'met';
}

const HOUR = 3600_000;
const two = (n: number) => String(n).padStart(2, '0');
const one = (n: number) => Math.round(n * 10) / 10;

/** "2026-12-23T14:00", the wall time in `tz`. */
function wall(t: number, tz: string): string {
  const p = parts(new Date(t), tz);
  return `${p.y}-${two(p.mo)}-${two(p.d)}T${two(p.h)}:${two(p.mi)}`;
}

/** The instant a wall date's midnight happens in `tz`. */
function midnight(y: number, mo: number, d: number, tz: string): number {
  const at = Date.UTC(y, mo - 1, d);
  let t = at - offsetMinutes(new Date(at), tz) * 60_000;
  t = at - offsetMinutes(new Date(t), tz) * 60_000;
  return t;
}

/** Sunrise and sunset on the day starting at `start` (its local midnight), or null near the poles. */
export function sunTimes(start: number, lat: number, lon: number): [number | null, number | null] {
  const up = (min: number) => solarElevation(new Date(start + min * 60_000), lat, lon) > -0.833;
  const edge = (a: number, b: number, rising: boolean) => {
    while (b - a > 1) {
      const mid = (a + b) >> 1;
      if (up(mid) === rising) b = mid;
      else a = mid;
    }
    return start + b * 60_000;
  };
  let rise: number | null = null;
  let set: number | null = null;
  let was = up(0);
  for (let min = 10; min <= 1440; min += 10) {
    const is = up(min);
    if (is && !was && rise === null) rise = edge(min - 10, min, true);
    if (!is && was && set === null) set = edge(min - 10, min, false);
    was = is;
  }
  return [rise, set];
}

/** How much of the clear-sky UV gets through cloud (0 to 100%): Kasten and Czeplak's factor. */
export const throughCloud = (cover: number) => 1 - 0.75 * Math.pow(Math.min(100, Math.max(0, cover)) / 100, 3.4);

/**
 * The reading for a place from MET's forecast and, when there are, OpenWeather's
 * current conditions (fresher through the day than MET's first hour) and its
 * chances of rain (which MET gives only in the Nordics): now, the next 24 hours
 * from this hour, and 8 days from today, in the place's local time. Temperatures
 * in °C or °F; wind in km/h.
 */
export function buildReading(
  met: Met,
  ow: OwCurrent | null,
  at: Where,
  now: number,
  units: 'c' | 'f' = 'c',
  owForecast: OwForecast | null = null,
): Reading {
  const temp = (c: number) => one(units === 'f' ? (c * 9) / 5 + 32 : c);
  const steps = met.properties.timeseries
    .map((s) => ({ t: Date.parse(s.time), s }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t);
  const hour = Math.floor(now / HOUR) * HOUR;
  const ahead = steps.filter((x) => x.t >= hour);
  const first = ahead[0] ?? steps[steps.length - 1];
  if (!first) throw new Error('no forecast');

  const symbolOf = (s: MetStep) =>
    metToWmo(s.data.next_1_hours?.summary?.symbol_code ?? s.data.next_6_hours?.summary?.symbol_code ?? s.data.next_12_hours?.summary?.symbol_code ?? '');
  const pops = (owForecast?.list ?? [])
    .filter((p) => typeof p.dt === 'number' && typeof p.pop === 'number')
    .map((p) => ({ end: p.dt! * 1000, pop: p.pop! * 100 }));
  /** The chance of rain or snow in the hour (or six) from `t`: MET's, else OpenWeather's three-hour ones. */
  const chanceOf = (x: { t: number; s: MetStep }): number | null => {
    const d = x.s.data;
    const met = d.next_1_hours?.details?.probability_of_precipitation ?? d.next_6_hours?.details?.probability_of_precipitation;
    if (typeof met === 'number') return met;
    const span = d.next_1_hours ? HOUR : 6 * HOUR;
    let best: number | null = null;
    for (const p of pops) if (p.end > x.t && p.end - 3 * HOUR < x.t + span) best = Math.max(best ?? 0, p.pop);
    return best;
  };

  // Now: OpenWeather's when it answered properly, else MET's first hour.
  const i = first.s.data.instant.details;
  const owCode = ow?.weather?.[0]?.id === undefined ? null : owToWmo(ow.weather[0].id);
  const fromOw = !!ow && typeof ow.main?.temp === 'number' && owCode !== null;
  const nowTemp = fromOw ? ow!.main!.temp! : (i.air_temperature ?? 0);
  const nowFeels = fromOw
    ? (ow!.main!.feels_like ?? nowTemp)
    : apparent(nowTemp, i.relative_humidity ?? 50, i.wind_speed ?? 0);
  const windMs = fromOw ? (ow!.wind?.speed ?? 0) : (i.wind_speed ?? 0);
  const windFrom = fromOw ? (ow!.wind?.deg ?? 0) : (i.wind_from_direction ?? 0);
  const current = {
    time: wall(Math.floor(now / (15 * 60_000)) * 15 * 60_000, at.tz),
    temperature_2m: temp(nowTemp),
    apparent_temperature: temp(nowFeels),
    weather_code: (fromOw ? owCode : symbolOf(first.s)) ?? 0,
    is_day: (solarElevation(new Date(now), at.lat, at.lon) > -0.833 ? 1 : 0) as 0 | 1,
    wind_speed_10m: one(windMs * 3.6),
    wind_direction_10m: Math.round(windFrom),
  };

  // The next 24 hours, one step an hour.
  const hourly: Reading['hourly'] = { time: [], temperature_2m: [], precipitation_probability: [], uv_index: [] };
  for (const x of ahead) {
    if (hourly.time.length === 24) break;
    const d = x.s.data.instant.details;
    hourly.time.push(wall(x.t, at.tz));
    hourly.temperature_2m.push(temp(d.air_temperature ?? 0));
    const chance = chanceOf(x);
    hourly.precipitation_probability.push(chance === null ? null : Math.round(chance));
    // MET's UV is for a clear sky.
    hourly.uv_index.push(one((d.ultraviolet_index_clear_sky ?? 0) * throughCloud(d.cloud_area_fraction ?? 0)));
  }

  // Today and the next 7 days, by the place's calendar. Today counts from this hour on.
  const today = parts(new Date(now), at.tz);
  const daily: Reading['daily'] = {
    time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], sunrise: [], sunset: [],
  };
  /** Local midnight `n` days after today's. */
  const dayStart = (n: number) => {
    const d = new Date(Date.UTC(today.y, today.mo - 1, today.d + n));
    return midnight(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), at.tz);
  };
  for (let n = 0; n < 8; n++) {
    const start = dayStart(n);
    const end = dayStart(n + 1);
    const inDay = ahead.filter((x) => x.t >= start && x.t < end);
    const temps: number[] = [];
    let code = -1;
    let chance: number | null = null;
    for (const x of inDay) {
      const d = x.s.data;
      if (typeof d.instant.details.air_temperature === 'number') temps.push(d.instant.details.air_temperature);
      // Six-hour steps say their own highest and lowest.
      if (!d.next_1_hours && d.next_6_hours?.details) {
        const { air_temperature_max: hi, air_temperature_min: lo } = d.next_6_hours.details;
        if (typeof hi === 'number') temps.push(hi);
        if (typeof lo === 'number') temps.push(lo);
      }
      code = Math.max(code, symbolOf(x.s) ?? -1);
      const c = chanceOf(x);
      if (c !== null) chance = Math.max(chance ?? 0, c);
    }
    if (n === 0 && !inDay.length) temps.push(nowTemp);
    if (!temps.length) break;
    const [rise, set] = sunTimes(start, at.lat, at.lon);
    daily.time.push(wall(start, at.tz).slice(0, 10));
    daily.weather_code.push(Math.max(code, 0));
    daily.temperature_2m_max.push(temp(Math.max(...temps)));
    daily.temperature_2m_min.push(temp(Math.min(...temps)));
    daily.precipitation_probability_max.push(chance === null ? null : Math.round(chance));
    daily.sunrise.push(rise === null ? '' : wall(rise, at.tz));
    daily.sunset.push(set === null ? '' : wall(set, at.tz));
  }

  return {
    utc_offset_seconds: offsetMinutes(new Date(now), at.tz) * 60,
    timezone: at.tz,
    current,
    hourly,
    daily,
    now_from: fromOw ? 'openweather' : 'met',
  };
}
