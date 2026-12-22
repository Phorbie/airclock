import { describe, expect, it } from 'vitest';
import { fill, hasTokens, TOKENS } from '../src/lib/placeholders';
import { MOODS, surprise } from '../src/editor/surprise';
import { PALETTES } from '../src/editor/hints';
import { FONT_IDS, THEME, validate, withWidgets } from '../src/lib/schema';
import { DEFAULT_DESIGN } from '../src/lib/presets';

const NYC = { name: 'New York', tz: 'America/New_York', lat: 40.71, lon: -74.01 };
const SYD = { name: 'Sydney', tz: 'Australia/Sydney', lat: -33.87, lon: 151.21 };
// Monday 21 December 2026, 5:42 PM in New York.
const T = Date.parse('2026-12-21T22:42:00Z');

describe('live values in text', () => {
  const say = (s: string, zone = NYC as object, t = T) => fill(s, t, zone as never, (zone as { tz: string }).tz, 'en-US');

  it('fills each value in the first clock’s zone', () => {
    expect(say('{greeting}, it is {weekday}, {date}.')).toBe('Good evening, it is Monday, December 21.');
    expect(say('{time} · {month} {year} · week {week}')).toBe('5:42 PM · December 2026 · week 52');
    expect(say('{daysleft} days left')).toBe('10 days left');
    expect(say('{moon}')).toMatch(/gibbous|quarter/i);
  });

  it('works out the sun where the zone is', () => {
    expect(say('{sunrise}')).toMatch(/^7:1\d AM$/);
    expect(say('{sunset}')).toMatch(/^4:3\d PM$/);
    expect(say('{daylight}')).toMatch(/^9\u00a0h \d+\u00a0min$/);
    // A day later in Sydney, in midsummer.
    expect(say('{sunset}', SYD)).toMatch(/^8:0\d PM$/);
  });

  it('tells Mars time and star time', () => {
    expect(say('Sol {sol}')).toMatch(/^Sol 54,\d{3}$/);
    expect(say('{mars} MTC')).toMatch(/^\d\d:\d\d MTC$/);
    // Sidereal time in New York at 22:42 UTC on 21 December: 4:44 at Greenwich, less 4:56 for 74° W.
    expect(say('{sidereal}')).toBe('23:48');
  });

  it('knows the season, turned round south of the equator', () => {
    expect(say('{season}')).toBe('Winter');
    expect(say('{season}', SYD)).toBe('Summer');
    expect(say('{season}', NYC, Date.parse('2026-12-20T15:00:00Z'))).toBe('Autumn');
    expect(say('{season}', NYC, Date.parse('2026-07-01T15:00:00Z'))).toBe('Summer');
  });

  it('leaves other braces as written', () => {
    expect(say('{nope} and {}')).toBe('{nope} and {}');
    expect(hasTokens('plain text')).toBe(false);
    expect(hasTokens('Hi {greeting}')).toBe(true);
    expect(new Set(TOKENS.map(([k]) => k)).size).toBe(TOKENS.length);
  });
});

describe('surprise me', () => {
  // A repeatable roll.
  const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  it('only names palettes, fonts and backgrounds that exist', () => {
    for (const m of MOODS) {
      for (const p of m.palettes) expect(PALETTES.some((x) => x.name === p), p).toBe(true);
      for (const f of m.fonts) expect(FONT_IDS, f).toContain(f);
      for (const b of m.backgrounds) expect(THEME.background.options as readonly string[], b).toContain(b);
      for (const w of m.weather) expect(THEME.weather.options as readonly string[], w).toContain(w);
      // A nebula always wants a dark screen.
      if (m.backgrounds.includes('nebula')) {
        for (const p of m.palettes) expect(PALETTES.find((x) => x.name === p)!.mode, `${m.name} ${p}`).toBe('dark');
      }
    }
  });

  it('changes the look and keeps the widgets', async () => {
    const d = validate(DEFAULT_DESIGN);
    for (let s = 1; s < 60; s++) {
      const next = surprise(d, seeded(s));
      expect(JSON.stringify([next.theme, next.widgets[0].props.face])).not.toBe(JSON.stringify([d.theme, d.widgets[0].props.face]));
      expect(next.widgets.map((w) => [w.id, w.type, w.slot])).toEqual(d.widgets.map((w) => [w.id, w.type, w.slot]));
      expect(validate(JSON.parse(JSON.stringify(next)))).toEqual(next);
    }
  });

  it('keeps a picture background, and compact faces when there are several clocks', async () => {
    const src = {
      v: 2,
      theme: { background: 'image', image: 'https://img.test/a.jpg' },
      widgets: ['tl', 'tr', 'bl', 'br'].map((slot) => ({ type: 'clock', slot, props: { face: 'analog' } })),
    };
    await withWidgets(src);
    const d = validate(src);
    for (let s = 1; s < 40; s++) {
      const next = surprise(d, seeded(s));
      expect(next.theme).toMatchObject({ background: 'image', image: 'https://img.test/a.jpg' });
      for (const w of next.widgets) expect(['digital', 'flip', 'segment', 'analog']).toContain(w.props.face);
    }
  });
});
