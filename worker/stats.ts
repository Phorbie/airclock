// Counting open screens, to learn how Air Clock is used: whether it runs on TVs,
// computers, tablets or phones, which looks people keep up, and for how long.
//
// No cookies, no IDs, no addresses: a ping says only what kind of screen sent it,
// its look, roughly how long it has been open, whether it runs in one of the store
// apps, and (from Cloudflare) its country.
// Nothing in it tells one screen from another. Rows are counts per hour.
//
// A screen pings once when it opens and once an hour while it stays open and in
// view (src/lib/count.ts). So the hour pings in an hour are the screens running
// in it. When there are many, screens ping only some of the time (the rate) and
// each ping counts for 1/rate, which keeps the totals right and the Worker within
// its free daily requests.

import { isApp } from '../src/lib/app-ids';

export const DEVICES = ['tv', 'computer', 'tablet', 'phone'] as const;
/** open: a screen loaded. hour: still open an hour later, and in view. remote: a phone opened to edit a screen. */
export const KINDS = ['open', 'hour', 'remote'] as const;
/** How long a screen had been open at an hour ping. */
export const OPEN_FOR = ['1', '2-7', '8-23', '24-167', '168+'] as const;

export type Device = (typeof DEVICES)[number];
export type Kind = (typeof KINDS)[number];

export interface Ping {
  kind: Kind;
  device: Device;
  /** The preset in the address (?p=), 'custom' for any other design, 'default' for the plain address. */
  look: string;
  /** OPEN_FOR bucket for hour pings, '-' otherwise. */
  open: string;
  /** 1 on browsers that need the compatibility script. */
  legacy: 0 | 1;
  /** The store app it runs in (src/lib/app-ids.ts), or 'web'. */
  app: string;
  /** How many screens this ping stands for: 1/rate. */
  weight: number;
}

const LOOK = /^[a-z0-9][a-z0-9-]{0,23}$/;
/** The smallest rate: one ping in 1,024 stands for the rest. */
export const MIN_RATE = 1 / 1024;
/** Pings an hour the Worker aims for: about 36,000 a day, well inside the free 100,000. */
export const BUDGET = 1500;

/** A ping from its JSON body, or why it was refused. */
export function readPing(body: unknown): Ping | string {
  if (!body || typeof body !== 'object') return 'Expected an object';
  const b = body as Record<string, unknown>;
  if (!KINDS.includes(b.k as Kind)) return 'Unknown kind';
  if (!DEVICES.includes(b.d as Device)) return 'Unknown device';
  const r = Number(b.r);
  if (!(r >= MIN_RATE && r <= 1)) return 'Bad rate';
  const kind = b.k as Kind;
  const look = typeof b.l === 'string' && LOOK.test(b.l) ? b.l : 'other';
  const h = Math.floor(Number(b.h));
  return {
    kind,
    device: b.d as Device,
    look: kind === 'remote' ? '-' : look,
    open: kind === 'hour' && h >= 0 ? openFor(h) : '-',
    legacy: b.v === 1 ? 1 : 0,
    app: isApp(b.a) ? b.a : 'web',
    weight: 1 / r,
  };
}

export function openFor(hours: number): string {
  return hours < 2 ? '1' : hours < 8 ? '2-7' : hours < 24 ? '8-23' : hours < 168 ? '24-167' : '168+';
}

/** The hour a moment falls in, as stored: 2026-12-23T04 (UTC). */
export function hourOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 13);
}

/**
 * The rate screens should ping at, from the pings so far this hour (as counted:
 * weighted) and last hour's. A power of two, so weights stay whole numbers.
 */
export function rateFor(thisHour: number, lastHour: number, elapsed: number, budget = BUDGET): number {
  const projected = Math.max(lastHour, elapsed > 0.1 ? thisHour / elapsed : 0);
  if (projected <= budget) return 1;
  return Math.max(MIN_RATE, 2 ** -Math.ceil(Math.log2(projected / budget)));
}

// ---------------------------------------------------------------- the report

export interface Row {
  hour: string;
  kind: string;
  device: string;
  look: string;
  country: string;
  open: string;
  legacy: number;
  pings: number;
  weight: number;
}

/** Counts by store app, kept apart from the main rows (added later, when the apps began). */
export interface AppRow {
  hour: string;
  app: string;
  kind: string;
  pings: number;
  weight: number;
}

export interface Share {
  key: string;
  /** Hours of screen time (hour pings, counted). */
  hours: number;
  /** Screens opened (open pings, counted). */
  opens: number;
}

export interface Report {
  /** The hour the report was made in (UTC), not yet complete. */
  now: string;
  /**
   * Each hour of the last 30 days (UTC), oldest first, ending with the hour in
   * progress: screens running in it (hour pings), screens opened and phones that
   * opened to edit a screen. The page groups them into days in its own time zone.
   */
  hours: { hour: string; screens: number; opens: number; remotes: number }[];
  /** Over the last 7 days. */
  week: {
    opens: number;
    hours: number;
    remotes: number;
    device: Share[];
    look: Share[];
    country: Share[];
    openFor: Share[];
    legacy: Share[];
    /** The web or a store app, counted since the apps began. */
    app: Share[];
  };
  /** True when any count is an estimate from sampled pings. */
  sampled: boolean;
  /** Calls to the weather sources, and how ours compares with Open-Meteo. */
  weather?: WeatherStats;
}

export interface WeatherStats {
  /** Calls to each source today and this month (UTC). */
  calls: { source: string; today: number; month: number }[];
  /** OpenWeather's free monthly allowance. */
  owLimit: number;
  compare: CompareReport;
}

import type { CompareReport } from './weather-compare';

const round = (n: number) => Math.round(n * 10) / 10;

function shares<R extends { kind: string; weight: number }>(rows: R[], key: (r: R) => string, limit = Infinity): Share[] {
  const m = new Map<string, Share>();
  for (const r of rows) {
    if (r.kind !== 'open' && r.kind !== 'hour') continue;
    const k = key(r);
    const s = m.get(k) ?? { key: k, hours: 0, opens: 0 };
    if (r.kind === 'hour') s.hours += r.weight;
    else s.opens += r.weight;
    m.set(k, s);
  }
  return [...m.values()]
    .map((s) => ({ key: s.key, hours: round(s.hours), opens: round(s.opens) }))
    .sort((a, b) => b.hours - a.hours || b.opens - a.opens || a.key.localeCompare(b.key))
    .slice(0, limit);
}

/** What the stats page shows, from the rows of the last 30 days. */
export function summarize(rows: Row[], now: number, apps: AppRow[] = []): Report {
  const H = 3600_000;
  const thisHour = Math.floor(now / H) * H;
  const by = new Map<string, { screens: number; opens: number; remotes: number }>();
  for (const r of rows) {
    const h = by.get(r.hour) ?? { screens: 0, opens: 0, remotes: 0 };
    if (r.kind === 'hour') h.screens += r.weight;
    else if (r.kind === 'open') h.opens += r.weight;
    else h.remotes += r.weight;
    by.set(r.hour, h);
  }
  const span = 30 * 24;
  const hours = Array.from({ length: span + 1 }, (_, i) => {
    const hour = hourOf(thisHour - (span - i) * H);
    const h = by.get(hour);
    return { hour, screens: round(h?.screens ?? 0), opens: round(h?.opens ?? 0), remotes: round(h?.remotes ?? 0) };
  });
  const since = hourOf(thisHour - 7 * 24 * H);
  const week = rows.filter((r) => r.hour >= since);
  const sum = (kind: string) => round(week.filter((r) => r.kind === kind).reduce((n, r) => n + r.weight, 0));
  return {
    now: hourOf(now),
    hours,
    week: {
      opens: sum('open'),
      hours: sum('hour'),
      remotes: sum('remote'),
      device: shares(week, (r) => r.device),
      look: shares(week, (r) => r.look, 20),
      country: shares(week, (r) => r.country, 15),
      openFor: shares(week.filter((r) => r.kind === 'hour'), (r) => r.open),
      legacy: shares(week, (r) => (r.legacy ? 'old' : 'current')),
      app: shares(apps.filter((r) => r.hour >= since), (r) => r.app),
    },
    sampled: rows.some((r) => r.weight > r.pings),
  };
}
