import { describe, expect, it } from 'vitest';
import { dayGap, daylightSpans, durationParts, monthGrid, newYear, parseBlocks, weekStartOf, zonedTime } from '../src/lib/days';
import { clockText, elapsed, idle, lap, pause, pomodoro, start } from '../src/lib/timer';
import { QUOTES, splitQuote } from '../src/lib/quotes';
import { parts } from '../src/lib/time';
import { validate, withWidgets, WIDGETS, WIDGET_TYPES, MORE_TYPES } from '../src/lib/schema';

const MIN = 60000;

describe('wall times in a zone', () => {
  it('finds the instant of a local time', () => {
    expect(new Date(zonedTime('2027-01-01', 'Asia/Tokyo')).toISOString()).toBe('2026-12-31T15:00:00.000Z');
    expect(new Date(zonedTime('2026-07-04T09:30', 'America/New_York')).toISOString()).toBe('2026-07-04T13:30:00.000Z');
    expect(new Date(zonedTime('2026-12-25T12:00', 'UTC')).toISOString()).toBe('2026-12-25T12:00:00.000Z');
  });

  it('is right on both sides of a daylight saving change', () => {
    // New York springs forward 2026-03-08 at 2:00 and falls back 2026-11-01 at 2:00.
    expect(new Date(zonedTime('2026-03-08T01:00', 'America/New_York')).toISOString()).toBe('2026-03-08T06:00:00.000Z');
    expect(new Date(zonedTime('2026-03-08T04:00', 'America/New_York')).toISOString()).toBe('2026-03-08T08:00:00.000Z');
    expect(new Date(zonedTime('2026-11-01T04:00', 'America/New_York')).toISOString()).toBe('2026-11-01T09:00:00.000Z');
  });

  it('counts calendar days and finds the next New Year', () => {
    const p = parts(new Date('2026-12-19T20:42:07Z'), 'America/New_York');
    expect(newYear(p)).toBe('2027-01-01');
    expect(dayGap(p, { ...p, y: 2027, mo: 1, d: 1 })).toBe(13);
    expect(dayGap({ ...p, y: 2025, mo: 6, d: 1 }, p)).toBe(566);
  });
});

describe('countdown numbers', () => {
  const t = (d: number, h: number, m: number, s = 0) => ((d * 24 + h) * 60 + m) * 60000 + s * 1000;
  it('drops leading zero units and pads the rest', () => {
    expect(durationParts(t(12, 8, 17, 53), 'auto', false)).toEqual([
      { v: '12', u: 'days' }, { v: '08', u: 'hours' }, { v: '17', u: 'min' },
    ]);
    expect(durationParts(t(0, 1, 5, 9), 'auto', true)).toEqual([
      { v: '1', u: 'hour' }, { v: '05', u: 'min' }, { v: '09', u: 'sec' },
    ]);
    expect(durationParts(t(0, 0, 4), 'auto', false)).toEqual([{ v: '4', u: 'min' }]);
  });
  it('can count in hours or days only', () => {
    expect(durationParts(t(2, 3, 0), 'hours', false)[0]).toEqual({ v: '51', u: 'hours' });
    expect(durationParts(t(1, 0, 0), 'days', false)).toEqual([{ v: '1', u: 'day' }]);
    expect(durationParts(t(0, 3, 0), 'days', false, 1)).toEqual([{ v: '1', u: 'day' }]);
  });
  it('reads the same for past dates', () => {
    expect(durationParts(-t(0, 2, 30), 'auto', false)).toEqual(durationParts(t(0, 2, 30), 'auto', false));
  });
});

describe('month grid', () => {
  it('lays December 2026 out in whole weeks', () => {
    const sun = monthGrid(2026, 12, 0);
    expect(sun).toHaveLength(5);
    expect(sun[0].days.map((d) => d.d)).toEqual([29, 30, 1, 2, 3, 4, 5]);
    expect(sun[0].days[0].in).toBe(false);
    expect(sun.at(-1)!.days.map((d) => d.d)).toEqual([27, 28, 29, 30, 31, 1, 2]);
    const mon = monthGrid(2026, 12, 1);
    expect(mon[0].days[0]).toMatchObject({ mo: 11, d: 30, wd: 1 });
  });
  it('numbers weeks the ISO way across the new year', () => {
    const jan = monthGrid(2027, 1, 1);
    // 2027-01-01 is a Friday, in the last ISO week of 2026 (week 53).
    expect(jan[0].week).toBe(53);
    expect(jan[1].week).toBe(1);
  });
  it('starts the week where the locale does, unless told', () => {
    expect(weekStartOf('monday')).toBe(1);
    expect(weekStartOf('sunday')).toBe(0);
    expect(weekStartOf('auto', 'de-DE')).toBe(1);
    expect(weekStartOf('auto', 'en-US')).toBe(0);
  });
});

describe('timeline blocks', () => {
  it('reads blocks written several ways', () => {
    expect(parseBlocks('9-12 Focus\n13:30–17:00 Meetings, 7.30-8 Run; 22-1 Late')).toEqual([
      { from: 540, to: 720, label: 'Focus' },
      { from: 810, to: 1020, label: 'Meetings' },
      { from: 450, to: 480, label: 'Run' },
      { from: 1320, to: 1440, label: 'Late' },
    ]);
  });
  it('skips what is not a block, and keeps at most 12', () => {
    expect(parseBlocks('hello\n25-26 Nope\n9-10')).toEqual([{ from: 540, to: 600, label: '' }]);
    expect(parseBlocks(Array.from({ length: 20 }, (_, i) => `${i}-${i + 1} x`).join('\n'))).toHaveLength(12);
  });
  it('finds when the sun is up', () => {
    const [[rise, set]] = daylightSpans(new Date('2026-12-19T17:00:00Z'), 'America/New_York', 40.71, -74.01);
    expect(rise).toBeGreaterThan(7 * 60 + 5);
    expect(rise).toBeLessThan(7 * 60 + 25);
    expect(set).toBeGreaterThan(16 * 60 + 25);
    expect(set).toBeLessThan(16 * 60 + 40);
    // Polar night in Tromsø, midnight sun in summer.
    expect(daylightSpans(new Date('2026-12-19T12:00:00Z'), 'Europe/Oslo', 69.65, 18.96)).toEqual([]);
    expect(daylightSpans(new Date('2026-06-21T12:00:00Z'), 'Europe/Oslo', 69.65, 18.96)).toEqual([[0, 1440]]);
  });
});

describe('timer, Pomodoro and stopwatch', () => {
  it('keeps time across pauses and laps', () => {
    let s = start(idle(), 1000);
    s = pause(s, 61000);
    expect(elapsed(s, 999999)).toBe(60000);
    s = start(s, 100000);
    s = lap(s, 130000);
    expect(s.laps).toEqual([90000]);
    expect(elapsed(s, 160000)).toBe(120000);
    expect(start(s, 200000)).toBe(s);
  });
  it('walks through four focus sessions and the long break', () => {
    expect(pomodoro(0, 25, 5)).toMatchObject({ phase: 'focus', round: 1, left: 25 * MIN, index: 0 });
    expect(pomodoro(27 * MIN, 25, 5)).toMatchObject({ phase: 'break', round: 1, left: 3 * MIN, index: 1 });
    expect(pomodoro(30 * MIN, 25, 5)).toMatchObject({ phase: 'focus', round: 2, index: 2 });
    expect(pomodoro((4 * 25 + 3 * 5 + 1) * MIN, 25, 5)).toMatchObject({ phase: 'long', round: 4, left: 14 * MIN, length: 15 * MIN });
    expect(pomodoro((4 * 25 + 3 * 5 + 15) * MIN, 25, 5)).toMatchObject({ phase: 'focus', round: 1, index: 8 });
  });
  it('writes times the way a timer shows them', () => {
    expect(clockText(600000)).toBe('10:00');
    expect(clockText(599001)).toBe('10:00');
    expect(clockText(353000)).toBe('5:53');
    expect(clockText(3723000)).toBe('1:02:03');
    expect(clockText(754300, true)).toBe('12:34.3');
    expect(clockText(0, true)).toBe('0:00.0');
  });
});

describe('quotes', () => {
  it('every quote has an author', () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(30);
    for (const q of QUOTES) expect(splitQuote(q).by, q).not.toBe('');
  });
  it('splits at the last dash only', () => {
    expect(splitQuote('A — B — C')).toEqual({ text: 'A — B', by: 'C' });
    expect(splitQuote('No author')).toEqual({ text: 'No author', by: '' });
  });
});

describe('widgets that load on demand', () => {
  it('registers its types once a design names one', async () => {
    const src = { v: 2, widgets: [{ type: 'countdown', slot: 'c', props: { to: '2027-03-14T09:30', label: 'Launch' } }] };
    await withWidgets(src);
    expect(MORE_TYPES.every((t) => t in WIDGETS)).toBe(true);
    expect(WIDGET_TYPES).toHaveLength(10);
    const d = validate(src);
    expect(d.widgets[0]).toMatchObject({ type: 'countdown', props: { to: '2027-03-14T09:30', label: 'Launch', units: 'auto' } });
  });
  it('cleans times, dates and long text', async () => {
    await withWidgets({ widgets: [{ type: 'timer' }] });
    const d = validate({
      v: 2,
      display: { dimFrom: '7:5', offFrom: '23:30' },
      widgets: [
        { type: 'countdown', slot: 'c', props: { to: 'tomorrow' } },
        { type: 'text', slot: 'bc', props: { text: 'a\nb', measure: 99 } },
        { type: 'timer', slot: 'br', props: { mode: 'egg', minutes: 0 } },
      ],
    });
    expect(d.display.dimFrom).toBe('22:00');
    expect(d.display.offFrom).toBe('23:30');
    expect(d.widgets[0].props.to).toBe('');
    expect(d.widgets[1].props).toMatchObject({ text: 'a\nb', measure: 40 });
    expect(d.widgets[2].props).toMatchObject({ mode: 'timer', minutes: 1 });
  });
});

describe('moon', async () => {
  const { moonPhase, moonPath } = await import('../src/lib/moon');
  it('knows new and full moons', () => {
    // The total solar eclipse of 8 April 2024 was at new moon; the moon was full on 23 April.
    const eclipse = moonPhase(Date.UTC(2024, 3, 8, 18, 21));
    expect(eclipse.name).toBe('New moon');
    expect(eclipse.lit).toBeLessThan(0.02);
    const full = moonPhase(Date.UTC(2024, 3, 23, 23, 49));
    expect(full.name).toBe('Full moon');
    expect(full.lit).toBeGreaterThan(0.98);
    expect(moonPhase(Date.UTC(2024, 3, 15, 19, 13)).name).toBe('First quarter');
  });
  it('draws the lit side on the right while waxing', () => {
    expect(moonPath(0.1, 10)).toMatch(/^M0 -10A10 10 0 0 1 0 10A[\d.]+ 10 0 0 0 0 -10Z$/);
    expect(moonPath(0.9, 10)).toMatch(/^M0 -10A10 10 0 0 0 0 10A[\d.]+ 10 0 0 1 0 -10Z$/);
  });
});
