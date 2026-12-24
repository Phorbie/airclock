// The airclock.net Worker. The site itself is static files that Cloudflare serves
// without running this code; only /api/* reaches it (see run_worker_first in
// wrangler.jsonc). Its jobs:
//
//   /api/pair/CODE  A phone edits a wall screen. Both open a WebSocket to the same
//                   room, a Durable Object, which passes the design link between them
//                   (room.ts). A screen without WebSockets (Roku) asks
//                   /api/pair/CODE/now over plain HTTP instead.
//   /api/ics?url=   Fetches a calendar file for the Events widget. Browsers can't
//                   read most calendar feeds themselves (no CORS headers), so this
//                   fetches it, checks it is a calendar, and caches it for 5 minutes.
//                   The clock reads the file on the device: parsing a big calendar
//                   takes longer than a free Worker may spend on one request.
//   /api/count      Open screens say they are open, with no ID (see stats.ts), and
//   /api/stats      the owner reads the counts with the STATS_KEY secret (/stats).
//   /api/auth/*     Accounts: signing in with a passkey, Google or an emailed code,
//   /api/me         and the Account page's own requests (accounts.ts). Off unless
//   /api/account/*  the ACCOUNTS variable is "on".
//   /api/calendars  Your calendars: .ics addresses and Google Calendar kept with an
//                   account, read here into one list for the Events widget
//                   (calendars.ts). Also needs the CALENDAR_KEY secret.
//   /api/designs/sync  Synced designs: a signed-in browser's saved designs merged
//                   with the account's (designs.ts, design-sync.ts).
//   /api/screens    My screens: pairing rooms kept for good by an account, named,
//                   shown on or off and changed from anywhere (screens.ts, room.ts).
//   /api/plus/*     Buying Air Clock Plus through Stripe Checkout, and Stripe's
//   /api/stripe/webhook  word that it was paid or refunded (plus.ts). Synced designs,
//                   My screens and Your calendars need Plus.
//   /api/weather    The forecast for a place, from MET Norway and OpenWeather, in the
//   /api/weather/air  shape screens already read from Open-Meteo (weather.ts). Every
//                   hour, scheduled() asks both ours and Open-Meteo about a set of
//                   cities and keeps the answers for the stats page (weather-compare.ts).

import { DurableObject } from 'cloudflare:workers';
import { BUDGET, hourOf, rateFor, readPing, summarize, type AppRow, type Ping, type Report, type Row, type WeatherStats } from './stats';
import { calendarUrl } from './urls';
import { fetchIcs, icsResponse } from './feeds';
import { accounts, type AccountEnv } from './accounts';
import { calendars } from './calendars';
import { designs } from './designs';
import { screens } from './screens';
import { plus } from './plus';
import { readingFor, weather, type Source, type WeatherEnv } from './weather';
import { COMPARE_CITIES, openMeteoUrl, sampleOf, summarizeCompare, type Sample } from './weather-compare';
import { CODE, OWNER_HEADER } from './room';

export { Account, Directory } from './accounts';
export { Room } from './room';

export interface Env extends AccountEnv, Omit<WeatherEnv, 'STATS'> {
  ASSETS: Fetcher;
  STATS: DurableObjectNamespace<Stats>;
  /** '1' lets /api/ics fetch localhost and private addresses, and the weather use stand-ins: only for local tests. */
  ALLOW_PRIVATE?: string;
  /** The password for /api/stats, set as a secret in Cloudflare. Without it the stats stay closed. */
  STATS_KEY?: string;
  /** Local tests only: a stand-in for Open-Meteo in the hourly comparison. */
  OPEN_METEO_BASE?: string;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const pair = url.pathname.match(/^\/api\/pair\/([^/]+)$/);
    if (pair) return room(req, env, pair[1].toUpperCase());
    const asks = url.pathname.match(/^\/api\/pair\/([^/]+)\/now$/);
    if (asks) return pollRoom(req, env, asks[1].toUpperCase(), url);
    if (url.pathname === '/api/ics') return ics(req, env, ctx, url);
    if (url.pathname === '/api/weather' || url.pathname.startsWith('/api/weather/')) return weather(req, env as unknown as WeatherEnv, ctx, url);
    if (url.pathname === '/api/count') return count(req, env);
    if (url.pathname === '/api/stats') return stats(req, env);
    if (url.pathname.startsWith('/api/auth/') || url.pathname === '/api/me' || url.pathname.startsWith('/api/account/')) {
      return accounts(req, env, url);
    }
    if (url.pathname === '/api/calendars' || url.pathname.startsWith('/api/calendars/')) return calendars(req, env, url, ctx);
    if (url.pathname.startsWith('/api/designs/')) return designs(req, env, url);
    if (url.pathname === '/api/screens' || url.pathname.startsWith('/api/screens/')) return screens(req, env, url);
    if (url.pathname.startsWith('/api/plus/') || url.pathname === '/api/stripe/webhook') return plus(req, env, url);
    if (url.pathname.startsWith('/api/')) return text('Not found', 404);
    return env.ASSETS.fetch(req);
  },

  /** Every hour (wrangler.jsonc's crons): weather beside Open-Meteo, for the stats page. */
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(compareWeather(env, ctx));
  },
} satisfies ExportedHandler<Env>;

/** Asks our weather and Open-Meteo's about each comparison city, and keeps both answers. */
async function compareWeather(env: Env, ctx: ExecutionContext) {
  const wenv = env as unknown as WeatherEnv;
  const hour = hourOf(Date.now());
  const om = env.ALLOW_PRIVATE === '1' && env.OPEN_METEO_BASE ? env.OPEN_METEO_BASE : undefined;
  const each = await Promise.all(
    COMPARE_CITIES.map(async (c) => {
      const out: Sample[] = [];
      const ours = await readingFor(c, 'c', wenv, ctx).catch(() => null);
      const a = ours && sampleOf(ours, hour, c.name, 'ours');
      if (a) out.push(a);
      try {
        ctx.waitUntil(stats1(env).called('open-meteo').catch(() => 0));
        const res = await fetch(openMeteoUrl(c, om), { signal: AbortSignal.timeout(10_000) });
        const b = res.ok ? sampleOf(await res.json(), hour, c.name, 'open-meteo') : null;
        if (b) out.push(b);
      } catch {
        // missed this hour
      }
      return out;
    }),
  );
  await stats1(env).record(each.flat());
}

function text(body: string, status = 200, headers: Record<string, string> = {}) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

async function room(req: Request, env: Env, code: string) {
  if (!CODE.test(code)) return text('Bad pairing code', 400);
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return text('Expected a WebSocket', 426);
  const origin = req.headers.get('origin');
  if (origin && !sameSite(origin, req.url)) return text('Forbidden', 403);
  // Only the room's own parameters reach it, and never the owner header: that one
  // the Worker sets itself, for the owner's connection (screens.ts).
  const from = new URL(req.url).searchParams;
  const to = new URL('https://room/');
  for (const k of ['as', 'key', 'kind']) if (from.has(k)) to.searchParams.set(k, from.get(k)!.slice(0, 64));
  const headers = new Headers(req.headers);
  headers.delete(OWNER_HEADER);
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(to, { headers }));
}

/** A screen without WebSockets asks for the latest design: { link, remotes }, or 403 with why. */
async function pollRoom(req: Request, env: Env, code: string, url: URL) {
  if (req.method !== 'GET') return text('Method not allowed', 405);
  if (!CODE.test(code)) return text('Bad pairing code', 400);
  const got = await env.ROOMS.get(env.ROOMS.idFromName(code)).poll(url.searchParams.get('kind'));
  const body = got.ok ? { link: got.link, remotes: got.remotes } : { error: got.error };
  return new Response(JSON.stringify(body), {
    status: got.ok ? 200 : 403,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function sameSite(origin: string, url: string) {
  try {
    const a = new URL(origin);
    const b = new URL(url);
    return a.host === b.host || a.hostname === 'localhost' || a.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- counts

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const stats1 = (env: Env) => env.STATS.get(env.STATS.idFromName('all'));

async function count(req: Request, env: Env) {
  if (req.method !== 'POST') return text('Method not allowed', 405);
  const origin = req.headers.get('origin');
  if (!origin || !sameSite(origin, req.url)) return text('Forbidden', 403);
  const raw = await req.text();
  if (raw.length > 512) return text('Too big', 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return text('Expected JSON', 400);
  }
  const ping = readPing(body);
  if (typeof ping === 'string') return text(ping, 400);
  const country = (req as Request & { cf?: { country?: string } }).cf?.country;
  const rate = await stats1(env).count(ping, typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? country : 'XX');
  return json({ rate });
}

async function stats(req: Request, env: Env) {
  if (req.method !== 'GET') return text('Method not allowed', 405);
  if (!env.STATS_KEY) return text('Stats are not set up: add a STATS_KEY secret to the Worker', 404);
  const given = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!(await same(given, env.STATS_KEY))) return text('Wrong key', 401);
  return json(await stats1(env).report(Date.now()));
}

/** Compares two strings in constant time, by their hashes. */
async function same(a: string, b: string) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

const KEEP_DAYS = 400;
/** Comparison samples are kept two weeks. */
const COMPARE_DAYS = 14;
/** OpenWeather's free plan: a million calls a month. */
const OW_LIMIT = 1_000_000;

/**
 * The counts: one row per hour and kind of ping, in this object's SQLite. One
 * instance holds them all, which is plenty: the rate keeps pings to about 1,500 an
 * hour. Rows older than KEEP_DAYS are dropped once a day.
 */
export class Stats extends DurableObject<Env> {
  private hour = '';
  /** Counted pings this hour and last hour, for the rate. */
  private now = 0;
  private last = 0;
  private alarmSet = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS counts (
      hour TEXT NOT NULL, kind TEXT NOT NULL, device TEXT NOT NULL, look TEXT NOT NULL,
      country TEXT NOT NULL, open TEXT NOT NULL, legacy INTEGER NOT NULL,
      pings INTEGER NOT NULL, weight REAL NOT NULL,
      PRIMARY KEY (hour, kind, device, look, country, open, legacy)
    ) WITHOUT ROWID`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS apps (
      hour TEXT NOT NULL, app TEXT NOT NULL, kind TEXT NOT NULL, pings INTEGER NOT NULL, weight REAL NOT NULL,
      PRIMARY KEY (hour, app, kind)
    ) WITHOUT ROWID`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS calls (
      day TEXT NOT NULL, source TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, source)
    ) WITHOUT ROWID`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS compare (
      hour TEXT NOT NULL, city TEXT NOT NULL, source TEXT NOT NULL,
      temp REAL NOT NULL, code INTEGER NOT NULL, feels REAL NOT NULL, wind REAL NOT NULL,
      hi REAL NOT NULL, lo REAL NOT NULL, dayCode INTEGER NOT NULL, chance INTEGER NOT NULL,
      PRIMARY KEY (hour, city, source)
    ) WITHOUT ROWID`);
  }

  /** Counts a call to a weather source; answers OpenWeather's calls this month (UTC). */
  async called(source: Source, at = Date.now()): Promise<number> {
    const day = new Date(at).toISOString().slice(0, 10);
    this.ctx.storage.sql.exec('INSERT INTO calls VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', day, source);
    await this.keepTidy(at);
    return this.ctx.storage.sql
      .exec<{ n: number | null }>("SELECT SUM(n) AS n FROM calls WHERE day >= ? AND source LIKE 'openweather%'", day.slice(0, 8) + '01')
      .one().n ?? 0;
  }

  /** Keeps one hour's comparison samples (weather-compare.ts). */
  async record(samples: Sample[], at = Date.now()) {
    for (const x of samples) {
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO compare VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        x.hour, x.city, x.source, x.temp, x.code, x.feels, x.wind, x.hi, x.lo, x.dayCode, x.chance,
      );
    }
    await this.keepTidy(at);
  }

  private async keepTidy(at: number) {
    if (this.alarmSet) return;
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(at + 24 * 3600_000);
    this.alarmSet = true;
  }

  private weatherStats(at: number): WeatherStats {
    const day = new Date(at).toISOString().slice(0, 10);
    const calls = new Map<string, { source: string; today: number; month: number }>();
    for (const r of this.ctx.storage.sql.exec<{ day: string; source: string; n: number }>('SELECT * FROM calls WHERE day >= ?', day.slice(0, 8) + '01')) {
      const c = calls.get(r.source) ?? { source: r.source, today: 0, month: 0 };
      c.month += r.n;
      if (r.day === day) c.today += r.n;
      calls.set(r.source, c);
    }
    const since = hourOf(at - COMPARE_DAYS * 24 * 3600_000);
    const rows = this.ctx.storage.sql.exec<Sample & Record<string, SqlStorageValue>>('SELECT * FROM compare WHERE hour >= ?', since).toArray();
    return { calls: [...calls.values()].sort((a, b) => a.source.localeCompare(b.source)), owLimit: OW_LIMIT, compare: summarizeCompare(rows) };
  }

  /** Counts a ping; answers the rate screens should ping at from now on. */
  async count(p: Ping, country: string, at = Date.now()): Promise<number> {
    const hour = hourOf(at);
    if (hour !== this.hour) {
      // A new hour, or a fresh start: read the totals back rather than trust memory.
      const sum = (h: string) =>
        (this.ctx.storage.sql.exec<{ w: number | null }>('SELECT SUM(weight) AS w FROM counts WHERE hour = ?', h).one().w ?? 0);
      this.last = sum(hourOf(at - 3600_000));
      this.now = sum(hour);
      this.hour = hour;
    }
    this.ctx.storage.sql.exec(
      `INSERT INTO counts VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT DO UPDATE SET pings = pings + 1, weight = weight + excluded.weight`,
      hour, p.kind, p.device, p.look, country, p.open, p.legacy, p.weight,
    );
    this.ctx.storage.sql.exec(
      'INSERT INTO apps VALUES (?, ?, ?, 1, ?) ON CONFLICT DO UPDATE SET pings = pings + 1, weight = weight + excluded.weight',
      hour, p.app, p.kind, p.weight,
    );
    this.now += p.weight;
    await this.keepTidy(at);
    return rateFor(this.now, this.last, (at % 3600_000) / 3600_000, BUDGET);
  }

  async report(at: number): Promise<Report> {
    const since = hourOf(at - 31 * 24 * 3600_000);
    const rows = this.ctx.storage.sql.exec<Row & Record<string, SqlStorageValue>>('SELECT * FROM counts WHERE hour >= ?', since).toArray();
    const apps = this.ctx.storage.sql.exec<AppRow & Record<string, SqlStorageValue>>('SELECT * FROM apps WHERE hour >= ?', since).toArray();
    return { ...summarize(rows, at, apps), weather: this.weatherStats(at) };
  }

  async alarm() {
    this.ctx.storage.sql.exec('DELETE FROM counts WHERE hour < ?', hourOf(Date.now() - KEEP_DAYS * 24 * 3600_000));
    this.ctx.storage.sql.exec('DELETE FROM apps WHERE hour < ?', hourOf(Date.now() - KEEP_DAYS * 24 * 3600_000));
    this.ctx.storage.sql.exec('DELETE FROM calls WHERE day < ?', new Date(Date.now() - KEEP_DAYS * 24 * 3600_000).toISOString().slice(0, 10));
    this.ctx.storage.sql.exec('DELETE FROM compare WHERE hour < ?', hourOf(Date.now() - COMPARE_DAYS * 24 * 3600_000));
    await this.ctx.storage.setAlarm(Date.now() + 24 * 3600_000);
  }
}

// ---------------------------------------------------------------- calendars

async function ics(req: Request, env: Env, ctx: ExecutionContext, url: URL) {
  if (req.method !== 'GET') return text('Method not allowed', 405);
  const target = calendarUrl(url.searchParams.get('url') ?? '', env.ALLOW_PRIVATE === '1');
  if (typeof target === 'string') return text(target, 400);
  const got = await fetchIcs(target, ctx);
  return got.ok ? icsResponse(got.body) : text(got.error, got.status);
}
