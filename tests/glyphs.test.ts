import { describe, expect, it } from 'vitest';
import { bcd, dotLine, gridWords, litCells, sentence, SEGMENTS, WORD_GRID } from '../src/lib/glyphs';

const at = (h: number, mi: number, s = 0) => ({ y: 2026, mo: 12, d: 19, h, mi, s, wd: 6 });

describe('word clock', () => {
  it('reads in five-minute steps with leftover minutes', () => {
    expect(gridWords(17, 0)).toEqual({ words: ['it', 'is', 'five', 'oclock'], extra: 0 });
    expect(gridWords(17, 7).words).toEqual(['it', 'is', 'five_m', 'past', 'five']);
    expect(gridWords(17, 7).extra).toBe(2);
    expect(gridWords(17, 27).words).toEqual(['it', 'is', 'twenty', 'five_m', 'past', 'five']);
    expect(gridWords(17, 30).words).toEqual(['it', 'is', 'half', 'past', 'five']);
    expect(gridWords(17, 45).words).toEqual(['it', 'is', 'quarter', 'to', 'six']);
    expect(gridWords(23, 55).words).toEqual(['it', 'is', 'five_m', 'to', 'twelve']);
    expect(gridWords(0, 0).words).toEqual(['it', 'is', 'twelve', 'oclock']);
  });

  it('lights letters that spell the words, in reading order', () => {
    for (let mi = 0; mi < 60; mi += 5) {
      const { words } = gridWords(14, mi);
      const lit = [...litCells(words)].map((k) => k.split(':').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const text = lit.map(([r, c]) => WORD_GRID[r][c]).join('');
      expect(text).toBe(words.map((w) => w.replace(/_m$/, '').toUpperCase()).join(''));
    }
    expect(WORD_GRID.every((row) => row.length === 13)).toBe(true);
  });

  it('says the time to the minute', () => {
    expect(sentence(17, 0)).toBe("It's five o'clock");
    expect(sentence(17, 10)).toBe("It's ten past five");
    expect(sentence(17, 15)).toBe("It's quarter past five");
    expect(sentence(17, 17)).toBe("It's seventeen minutes past five");
    expect(sentence(17, 30)).toBe("It's half past five");
    expect(sentence(17, 31)).toBe("It's twenty-nine minutes to six");
    expect(sentence(17, 59)).toBe("It's one minute to six");
    expect(sentence(11, 45)).toBe("It's quarter to twelve");
  });
});

describe('digits', () => {
  it('has seven segments for every digit', () => {
    expect(Object.keys(SEGMENTS).filter((k) => k !== ' ').sort().join('')).toBe('0123456789');
    expect(SEGMENTS['8']).toHaveLength(7);
  });

  it('lays out dot-matrix text with gaps between glyphs', () => {
    const { dots, cols } = dotLine('12:34');
    expect(cols).toBe(5 * 4 + 1 + 4); // four digits, a colon, four gaps
    expect(dots.filter((d) => d.on).length).toBeGreaterThan(40);
  });

  it('codes hours and minutes in binary, only the bits each column needs', () => {
    const cols = bcd(at(21, 47, 9), false, true);
    expect(cols.map((c) => c.digit)).toEqual([2, 1, 4, 7, 0, 9]);
    expect(cols[0].bits).toEqual([null, null, true, false]);
    expect(cols[3].bits).toEqual([false, true, true, true]);
    expect(bcd(at(21, 5), true, false).map((c) => c.digit)).toEqual([0, 9, 0, 5]);
    expect(bcd(at(21, 5), true, false)[0].bits).toEqual([null, null, null, false]);
  });
});

import { spanFraction } from '../src/lib/progress';

describe('progress', () => {
  it('measures day, week, month and year on the wall clock', () => {
    const t = at(12, 0); // Saturday 19 December 2026, noon
    expect(spanFraction(t, 'day')).toBe(0.5);
    expect(spanFraction(t, 'week', 'monday')).toBeCloseTo(5.5 / 7);
    expect(spanFraction(t, 'week', 'sunday')).toBeCloseTo(6.5 / 7);
    expect(spanFraction(t, 'month')).toBeCloseTo(18.5 / 31);
    expect(spanFraction(t, 'year')).toBeCloseTo((352 + 0.5) / 365);
    expect(spanFraction({ ...t, mo: 1, d: 1, h: 0 }, 'year')).toBe(0);
  });
});

import fonts from '../src/lib/fonts.json';
import { FONT_IDS, cleanValue, THEME, WIDGETS } from '../src/lib/schema';

describe('fonts', () => {
  it('lists the same self-hosted fonts in the schema and the catalog', () => {
    expect(FONT_IDS).toEqual(fonts.map((f) => f.id));
    expect(FONT_IDS).toHaveLength(25);
  });

  it('accepts our ids and Google Font names, nothing else', () => {
    expect(cleanValue(THEME.font, 'fraunces')).toBe('fraunces');
    expect(cleanValue(THEME.font, 'Press Start 2P')).toBe('Press Start 2P');
    expect(cleanValue(THEME.font, '  Lobster   Two ')).toBe('Lobster Two');
    expect(cleanValue(THEME.font, 'comic')).toBe('sans');
    expect(cleanValue(THEME.font, "x'); background:url(evil)")).toBe('sans');
    expect(cleanValue(WIDGETS.clock.props.font, '')).toBe('');
  });
});

describe('sky', async () => {
  const { skyAt } = await import('../src/lib/sky');
  const lum = (h: string) => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0);
  it('is darkest at night and warm near the horizon at sunset', () => {
    expect(lum(skyAt(-30).paper)).toBeLessThan(lum(skyAt(-4).paper));
    const dusk = skyAt(3).horizon;
    expect(parseInt(dusk.slice(1, 3), 16)).toBeGreaterThan(parseInt(dusk.slice(5, 7), 16));
    expect(skyAt(-90)).toEqual(skyAt(-120));
    expect(skyAt(90)).toEqual(skyAt(95));
  });
  it('stays dark enough for light text', () => {
    for (let el = -90; el <= 90; el += 3) expect(lum(skyAt(el).paper)).toBeLessThan(3 * 160);
  });
});

describe('homeCoords', async () => {
  const { homeCoords } = await import('../src/lib/home');
  const { validate } = await import('../src/lib/schema');
  const d = (widgets: unknown[]) => validate({ v: 2, widgets });
  it('takes the first clock, then its zone, then the weather', () => {
    expect(homeCoords(d([{ id: 'a', type: 'clock', slot: 'c', props: { zone: { tz: 'Asia/Tokyo', lat: 1, lon: 2 } } }]))).toEqual({ lat: 1, lon: 2 });
    expect(homeCoords(d([{ id: 'a', type: 'clock', slot: 'c', props: { zone: { tz: 'Asia/Tokyo' } } }]))?.lat).toBeCloseTo(35.7, 0);
    expect(homeCoords(d([{ id: 'w', type: 'weather', slot: 'tr', props: { place: { lat: 5, lon: 6 } } }]))).toEqual({ lat: 5, lon: 6 });
  });
});
