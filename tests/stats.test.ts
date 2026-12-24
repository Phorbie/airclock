import { describe, expect, it } from 'vitest';
import { BUDGET, MIN_RATE, hourOf, openFor, rateFor, readPing, summarize, type Row } from '../worker/stats';
import { deviceOf, lookOf } from '../src/lib/count';
import type { AppRow } from '../worker/stats';

describe('a ping', () => {
  const ok = { k: 'hour', d: 'tv', l: 'desk', h: 30, r: 0.25, v: 0 };

  it('says what kind of screen, its look and how long it has been open, and stands for 1/rate screens', () => {
    expect(readPing(ok)).toEqual({ kind: 'hour', device: 'tv', look: 'desk', open: '24-167', legacy: 0, app: 'web', weight: 4 });
    expect(readPing({ ...ok, k: 'open', h: 0, r: 1, v: 1 })).toEqual({ kind: 'open', device: 'tv', look: 'desk', open: '-', legacy: 1, app: 'web', weight: 1 });
  });

  it('says which store app it runs in, if any, and files anything else as the web', () => {
    expect(readPing({ ...ok, a: 'firetv' })).toMatchObject({ app: 'firetv' });
    expect(readPing({ ...ok, a: 'ios' })).toMatchObject({ app: 'ios' });
    expect(readPing({ ...ok, a: 'fridge' })).toMatchObject({ app: 'web' });
    expect(readPing({ ...ok, a: 42 })).toMatchObject({ app: 'web' });
  });

  it('keeps no look for a phone editing a screen', () => {
    expect(readPing({ ...ok, k: 'remote' })).toMatchObject({ kind: 'remote', look: '-', open: '-' });
  });

  it('refuses anything it does not know, and files strange looks as other', () => {
    expect(readPing(null)).toBeTypeOf('string');
    expect(readPing({ ...ok, k: 'visit' })).toBeTypeOf('string');
    expect(readPing({ ...ok, d: 'fridge' })).toBeTypeOf('string');
    expect(readPing({ ...ok, r: 0 })).toBeTypeOf('string');
    expect(readPing({ ...ok, r: 2 })).toBeTypeOf('string');
    expect(readPing({ ...ok, r: MIN_RATE / 2 })).toBeTypeOf('string');
    expect(readPing({ ...ok, l: 'Robert"); DROP TABLE counts;--' })).toMatchObject({ look: 'other' });
    expect(readPing({ ...ok, l: 'x'.repeat(40) })).toMatchObject({ look: 'other' });
  });

  it('buckets how long a screen has been open', () => {
    expect([1, 2, 7, 8, 23, 24, 167, 168, 5000].map(openFor)).toEqual(['1', '2-7', '2-7', '8-23', '8-23', '24-167', '24-167', '168+', '168+']);
  });
});

describe('the rate', () => {
  it('is 1 while there are few screens', () => {
    expect(rateFor(10, 500, 0.5)).toBe(1);
    expect(rateFor(BUDGET / 2, BUDGET, 0.5)).toBe(1);
  });

  it('halves for each doubling past the budget, from last hour or this one so far', () => {
    expect(rateFor(0, BUDGET * 2, 0)).toBe(0.5);
    expect(rateFor(0, BUDGET * 3, 0)).toBe(0.25);
    expect(rateFor(BUDGET, 0, 0.25)).toBe(0.25);
    // Too early in the hour to tell from this hour alone.
    expect(rateFor(BUDGET, 0, 0.05)).toBe(1);
    expect(rateFor(0, BUDGET * 1e6, 0)).toBe(MIN_RATE);
  });
});

describe('the report', () => {
  const now = Date.parse('2026-12-23T15:20:00Z');
  const row = (over: Partial<Row>): Row => ({
    hour: '2026-12-23T14', kind: 'hour', device: 'tv', look: 'desk', country: 'US', open: '8-23', legacy: 0, pings: 1, weight: 1, ...over,
  });
  const rows = [
    row({ weight: 3, pings: 3 }),
    row({ device: 'computer', look: 'analog', country: 'DE', open: '1', weight: 4, pings: 1 }),
    row({ hour: '2026-12-23T13', weight: 2, pings: 2 }),
    row({ kind: 'open', open: '-', weight: 5, pings: 5 }),
    row({ kind: 'open', open: '-', device: 'phone', look: 'custom', legacy: 1, weight: 1, pings: 1 }),
    row({ kind: 'remote', look: '-', open: '-', device: 'phone', weight: 2, pings: 2 }),
    // Older than a week: in the daily totals, not in the week's.
    row({ hour: '2026-12-10T09', kind: 'open', open: '-', weight: 7, pings: 7 }),
    // The hour in progress is not in the hourly series.
    row({ hour: '2026-12-23T15', weight: 9, pings: 9 }),
  ];
  const r = summarize(rows, now);

  it('totals each hour of the last 30 days, ending with the hour in progress', () => {
    expect(r.now).toBe('2026-12-23T15');
    expect(r.hours).toHaveLength(721);
    expect(r.hours.at(-1)).toEqual({ hour: '2026-12-23T15', screens: 9, opens: 0, remotes: 0 });
    expect(r.hours.at(-2)).toEqual({ hour: '2026-12-23T14', screens: 7, opens: 6, remotes: 2 });
    expect(r.hours.at(-3)).toMatchObject({ hour: '2026-12-23T13', screens: 2 });
    expect(r.hours[0].hour).toBe('2026-11-23T15');
    expect(r.hours.find((h) => h.hour === '2026-12-10T09')).toMatchObject({ opens: 7 });
  });

  it('splits the last week by device, look, country, time open and browser', () => {
    expect(r.week).toMatchObject({ opens: 6, hours: 18, remotes: 2 });
    expect(r.week.device).toEqual([
      { key: 'tv', hours: 14, opens: 5 },
      { key: 'computer', hours: 4, opens: 0 },
      { key: 'phone', hours: 0, opens: 1 },
    ]);
    expect(r.week.look[0]).toEqual({ key: 'desk', hours: 14, opens: 5 });
    expect(r.week.country.map((c) => c.key)).toEqual(['US', 'DE']);
    expect(r.week.openFor).toEqual([
      { key: '8-23', hours: 14, opens: 0 },
      { key: '1', hours: 4, opens: 0 },
    ]);
    expect(r.week.legacy.find((s) => s.key === 'old')).toEqual({ key: 'old', hours: 0, opens: 1 });
  });

  it('splits the last week by website or app, from the app rows', () => {
    const app = (over: Partial<AppRow>): AppRow => ({ hour: '2026-12-23T14', app: 'web', kind: 'hour', pings: 1, weight: 1, ...over });
    const withApps = summarize(rows, now, [
      app({ weight: 6, pings: 6 }),
      app({ app: 'firetv', weight: 3, pings: 3 }),
      app({ app: 'firetv', kind: 'open', weight: 2, pings: 2 }),
      app({ app: 'ios', kind: 'remote' }),
      app({ hour: '2026-12-10T09', app: 'tizen', weight: 5, pings: 5 }),
    ]);
    expect(withApps.week.app).toEqual([
      { key: 'web', hours: 6, opens: 0 },
      { key: 'firetv', hours: 3, opens: 2 },
    ]);
    expect(r.week.app).toEqual([]);
  });

  it('says when counts are estimates', () => {
    expect(r.sampled).toBe(true);
    expect(summarize(rows.filter((x) => x.weight === x.pings), now).sampled).toBe(false);
  });

  it('names hours in UTC', () => {
    expect(hourOf(Date.parse('2026-01-02T03:59:59Z'))).toBe('2026-01-02T03');
  });
});

describe('what a screen reports', () => {
  it('its kind', () => {
    expect(deviceOf(true, true, 400)).toBe('tv');
    expect(deviceOf(false, true, 390)).toBe('phone');
    expect(deviceOf(false, true, 820)).toBe('tablet');
    expect(deviceOf(false, false, 1080)).toBe('computer');
  });

  it('its look, from the address', () => {
    expect(lookOf('', '')).toBe('default');
    expect(lookOf('?tv', '')).toBe('default');
    expect(lookOf('?p=Desk&t=light', '')).toBe('desk');
    expect(lookOf('?z=tokyo', '')).toBe('custom');
    expect(lookOf('', '#d=abc')).toBe('custom');
    expect(lookOf('?p=../../etc', '')).toBe('custom');
  });
});
