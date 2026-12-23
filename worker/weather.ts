// Weather through airclock.net: /api/weather and /api/weather/air. Screens ask
// here, and the Worker asks the sources, so no outside service sees a screen's
// address. Places are rounded to two decimals (about 1 km) first, which also
// lets nearby screens share answers from the cache of the data center they reach.
//
//   MET Norway (locationforecast 2.0, no key): the hours and days. MET asks that
//   requests name us and our contact address, that a place be fetched no more
//   often than its forecast changes, and that we ask "has it changed?" with
//   If-Modified-Since. Kept 30 minutes in the Nordic countries, where MET updates
//   hourly, and 3 hours elsewhere, or until its Expires header if that's later.
//   OpenWeather (free plan, OPENWEATHER_KEY): current conditions every 30
//   minutes, which change through the day where MET's first hour doesn't; its
//   5 day / 3 hour forecast every 3 hours, for the chance of rain, which MET
//   gives only in the Nordics; and air quality every hour. Counted, and
//   stretched near the plan's monthly limit.
//
// Each answer is turned into the shape screens read (weather-shape.ts).

import { buildReading, euAqi, usAqi, type Met, type OwCurrent, type OwForecast, type Pollutants, type Reading } from './weather-shape';

export interface WeatherEnv {
  /** Counts calls to each source (index.ts's Stats object). */
  STATS: DurableObjectNamespace<WeatherCounter>;
  /** OpenWeather's API key, a secret. Without it "now" comes from MET and there's no air quality. */
  OPENWEATHER_KEY?: string;
  /** Local tests only (with ALLOW_PRIVATE=1): stand-ins for the sources at these addresses. */
  MET_BASE?: string;
  OWM_BASE?: string;
  ALLOW_PRIVATE?: string;
}
type WeatherCounter = Rpc.DurableObjectBranded & { called(source: Source, at?: number): Promise<number> };
export type Source = 'met' | 'openweather' | 'openweather-forecast' | 'openweather-air' | 'open-meteo';
type Ctx = { waitUntil(p: Promise<unknown>): void };

const MET = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const OWM = 'https://api.openweathermap.org/data/2.5';
/** MET asks every request to say who is asking and how to reach them. */
export const USER_AGENT = 'AirClock/2 (+https://airclock.net; hello@airclock.net)';

const MIN = 60_000;
/** How long a stale answer stands in when a source can't be reached. */
const KEEP = 24 * 60 * MIN;
/** OpenWeather's free plan allows about a million calls a month; past this, refreshes stretch. */
export const OW_SOFT_LIMIT = 800_000;

const base = (env: WeatherEnv, given: string | undefined, real: string) => (env.ALLOW_PRIVATE === '1' && given ? given : real);
const counter = (env: WeatherEnv) => env.STATS.get(env.STATS.idFromName('all'));
const round2 = (n: number) => Math.round(n * 100) / 100;

/** This month's OpenWeather calls, as last counted by this isolate. */
let owThisMonth = 0;

function count(env: WeatherEnv, ctx: Ctx, source: Source) {
  ctx.waitUntil(
    counter(env)
      .called(source)
      .then((n) => {
        if (source.startsWith('openweather')) owThisMonth = n;
      })
      .catch(() => {}),
  );
}

/** Roughly where MET's own Nordic model runs (and updates hourly). */
export const nordic = (lat: number, lon: number) => lat >= 54 && lat <= 72 && lon >= 3 && lon <= 32;

export function placeOf(url: URL): { lat: number; lon: number; tz: string } | string {
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!url.searchParams.has('lat') || !url.searchParams.has('lon') || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return 'Give lat and lon';
  }
  const tz = url.searchParams.get('tz') || 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
  } catch {
    return 'That isn’t a time zone';
  }
  return { lat: round2(lat), lon: round2(lon), tz };
}

const json = (o: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': maxAge ? `private, max-age=${maxAge}` : 'no-store' },
  });

// ---------------------------------------------------------------- the cache

/**
 * A source's answer for a place, from this data center's cache while it's fresh.
 * Kept a day past that, to ask MET "has it changed?" and to stand in when a
 * source can't be reached. Requests for the same place at once share one fetch.
 */
const inFlight = new Map<string, Promise<CachedBody | null>>();
type CachedBody = { body: string; fetched: number };

async function cached(
  key: string,
  fresh: number,
  get: (lastModified: string | null) => Promise<{ status: number; body?: string; lastModified?: string | null; expires?: number }>,
  ctx: Ctx,
): Promise<CachedBody | null> {
  const running = inFlight.get(key);
  if (running) return running;
  const job = (async () => {
    const cache = (caches as unknown as { default: Cache }).default;
    const req = new Request(`https://weather.cache/${key}`);
    const hit = await cache.match(req);
    const old = hit ? { body: await hit.text(), fetched: Number(hit.headers.get('x-fetched')), lm: hit.headers.get('x-last-modified'), until: Number(hit.headers.get('x-until')) } : null;
    const now = Date.now();
    if (old && now < old.until) return { body: old.body, fetched: old.fetched };

    const keep = (body: string, lm: string | null | undefined, until: number) =>
      ctx.waitUntil(
        cache.put(
          req,
          new Response(body, {
            headers: {
              'cache-control': `public, max-age=${Math.round((until - now + KEEP) / 1000)}`,
              'x-fetched': String(now),
              'x-until': String(until),
              ...(lm ? { 'x-last-modified': lm } : {}),
            },
          }),
        ),
      );
    try {
      const got = await get(old?.lm ?? null);
      const until = Math.max(now + fresh, got.expires ?? 0);
      if (got.status === 304 && old) {
        keep(old.body, old.lm, until);
        return { body: old.body, fetched: now };
      }
      if (got.status === 200 && got.body) {
        keep(got.body, got.lastModified, until);
        return { body: got.body, fetched: now };
      }
    } catch {
      // unreachable: the older answer stands in
    }
    return old && now - old.fetched < KEEP ? { body: old.body, fetched: old.fetched } : null;
  })();
  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
}

// ---------------------------------------------------------------- the sources

export async function metFor(lat: number, lon: number, env: WeatherEnv, ctx: Ctx): Promise<Met | null> {
  const fresh = (nordic(lat, lon) ? 30 : 180) * MIN;
  const got = await cached(`met/${lat},${lon}`, fresh, async (lastModified) => {
    count(env, ctx, 'met');
    const res = await fetch(`${base(env, env.MET_BASE, MET)}?lat=${lat}&lon=${lon}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json', ...(lastModified ? { 'if-modified-since': lastModified } : {}) },
      signal: AbortSignal.timeout(10_000),
    });
    const expires = Date.parse(res.headers.get('expires') ?? '');
    return {
      status: res.status,
      body: res.status === 200 ? await res.text() : undefined,
      lastModified: res.headers.get('last-modified'),
      // MET's own Expires, but never more than 6 hours.
      expires: Number.isFinite(expires) ? Math.min(expires, Date.now() + 360 * MIN) : undefined,
    };
  }, ctx);
  if (!got) return null;
  try {
    const met = JSON.parse(got.body) as Met;
    return Array.isArray(met?.properties?.timeseries) && met.properties.timeseries.length ? met : null;
  } catch {
    return null;
  }
}

/** OpenWeather's current conditions, or null without a key or an answer. */
export async function owNowFor(lat: number, lon: number, env: WeatherEnv, ctx: Ctx): Promise<OwCurrent | null> {
  const key = env.OPENWEATHER_KEY;
  if (!key) return null;
  const fresh = (owThisMonth > OW_SOFT_LIMIT ? 60 : 30) * MIN;
  const got = await cached(`ow-now/${lat},${lon}`, fresh, async () => {
    count(env, ctx, 'openweather');
    const res = await fetch(`${base(env, env.OWM_BASE, OWM)}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8_000),
    });
    return { status: res.status, body: res.ok ? await res.text() : undefined };
  }, ctx);
  try {
    return got ? (JSON.parse(got.body) as OwCurrent) : null;
  } catch {
    return null;
  }
}

/** OpenWeather's chances of rain, three hours at a time for 5 days, or null. Not needed in the Nordics. */
export async function owForecastFor(lat: number, lon: number, env: WeatherEnv, ctx: Ctx): Promise<OwForecast | null> {
  const key = env.OPENWEATHER_KEY;
  if (!key || nordic(lat, lon)) return null;
  const fresh = (owThisMonth > OW_SOFT_LIMIT ? 360 : 180) * MIN;
  const got = await cached(`ow-forecast/${lat},${lon}`, fresh, async () => {
    count(env, ctx, 'openweather-forecast');
    const res = await fetch(`${base(env, env.OWM_BASE, OWM)}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { status: res.status };
    // Keep only the chances: the whole answer is ten times the size.
    const list = ((await res.json()) as OwForecast).list ?? [];
    return { status: 200, body: JSON.stringify({ list: list.map((p) => ({ dt: p.dt, pop: p.pop })) }) };
  }, ctx);
  try {
    return got ? (JSON.parse(got.body) as OwForecast) : null;
  } catch {
    return null;
  }
}

/** Both air indexes from OpenWeather's pollutants, or null. */
export async function airFor(lat: number, lon: number, env: WeatherEnv, ctx: Ctx): Promise<{ us_aqi: number; european_aqi: number } | null> {
  const key = env.OPENWEATHER_KEY;
  if (!key) return null;
  const fresh = (owThisMonth > OW_SOFT_LIMIT ? 120 : 60) * MIN;
  const got = await cached(`ow-air/${lat},${lon}`, fresh, async () => {
    count(env, ctx, 'openweather-air');
    const res = await fetch(`${base(env, env.OWM_BASE, OWM)}/air_pollution?lat=${lat}&lon=${lon}&appid=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8_000),
    });
    return { status: res.status, body: res.ok ? await res.text() : undefined };
  }, ctx);
  try {
    const c = got ? (JSON.parse(got.body)?.list?.[0]?.components as Pollutants | undefined) : undefined;
    return c ? { us_aqi: usAqi(c), european_aqi: euAqi(c) } : null;
  } catch {
    return null;
  }
}

/** The reading for a place, as screens read it; null when MET can't be reached and nothing is kept. */
export async function readingFor(at: { lat: number; lon: number; tz: string }, units: 'c' | 'f', env: WeatherEnv, ctx: Ctx): Promise<Reading | null> {
  const [met, ow, chances] = await Promise.all([
    metFor(at.lat, at.lon, env, ctx),
    owNowFor(at.lat, at.lon, env, ctx).catch(() => null),
    owForecastFor(at.lat, at.lon, env, ctx).catch(() => null),
  ]);
  if (!met) return null;
  try {
    return buildReading(met, ow, at, Date.now(), units, chances);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the endpoints

export async function weather(req: Request, env: WeatherEnv, ctx: Ctx, url: URL): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const at = placeOf(url);
  if (typeof at === 'string') return json({ error: at }, 400);
  if (url.pathname === '/api/weather/air') {
    const air = await airFor(at.lat, at.lon, env, ctx);
    return air ? json({ current: air }, 200, 600) : json({ error: 'No air quality for this place' }, env.OPENWEATHER_KEY ? 502 : 404);
  }
  if (url.pathname !== '/api/weather') return json({ error: 'Not found' }, 404);
  const units = url.searchParams.get('units') === 'f' ? 'f' : 'c';
  const reading = await readingFor(at, units, env, ctx);
  return reading ? json(reading, 200, 300) : json({ error: 'Couldn’t reach the forecast. Try again soon.' }, 502);
}
