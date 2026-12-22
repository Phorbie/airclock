/**
 * The mathematics faces, read back for every minute of a day from what they
 * would show. Equation's sums are read from their written text by a small
 * parser here, so a sum that prints wrong (a missing bracket) fails too.
 */
import { describe, expect, it } from 'vitest';
import {
  FIB,
  FIB_SQUARES,
  WEDGE_ROWS,
  centibeats,
  cuneiform,
  decimalTime,
  equation,
  evaluate,
  fibonacci,
  maya,
  percentOf,
  readBeats,
  readCuneiform,
  readDecimal,
  readFib,
  readMaya,
  readPercent,
  readRoman,
  roman,
  secondOfDay,
  sumFor,
  tokens,
  written,
  type Level,
} from '../src/lib/tell-math';
import type { Parts } from '../src/lib/time';

const at = (m: number, s = 0, d = 22): Parts => ({ y: 2026, mo: 12, d, h: Math.floor(m / 60), mi: m % 60, s, wd: 2 });
const DAY = Array.from({ length: 1440 }, (_, m) => m);
const LEVELS: Level[] = ['easy', 'medium', 'hard'];

/** Reads a written sum: + − × ÷, brackets, √n, n², n³ and n!. */
function read(text: string): number {
  const s = text.replace(/\s+/g, '');
  let i = 0;
  const atom = (): number => {
    if (s[i] === '(') {
      i++;
      const v = sum();
      if (s[i++] !== ')') throw new Error(`no ) in ${text}`);
      return post(v);
    }
    if (s[i] === '√') {
      i++;
      return Math.sqrt(digits());
    }
    return post(digits());
  };
  const digits = () => {
    const m = /^\d+/.exec(s.slice(i));
    if (!m) throw new Error(`no number at ${i} in ${text}`);
    i += m[0].length;
    return +m[0];
  };
  const post = (v: number): number => {
    if (s[i] === '²') return i++, post(v ** 2);
    if (s[i] === '³') return i++, post(v ** 3);
    if (s[i] === '!') return i++, post([1, 1, 2, 6, 24, 120][v]);
    return v;
  };
  const product = () => {
    let v = atom();
    while (s[i] === '×' || s[i] === '÷') v = s[i++] === '×' ? v * atom() : v / atom();
    return v;
  };
  const sum = () => {
    let v = product();
    while (s[i] === '+' || s[i] === '−') v = s[i++] === '+' ? v + product() : v - product();
    return v;
  };
  const v = sum();
  if (i !== s.length) throw new Error(`left over in ${text}`);
  return v;
}

describe('equation', () => {
  it('reads back to the hour and minute at every level, every minute, on two days', () => {
    for (const level of LEVELS)
      for (const h12 of [false, true])
        for (const d of [22, 23])
          for (const m of DAY) {
            const t = at(m, 0, d);
            const [hs, ms] = equation(t, h12, level);
            expect(read(written(hs))).toBe(h12 ? t.h % 12 || 12 : t.h);
            expect(read(written(ms))).toBe(t.mi);
            expect(evaluate(ms)).toBe(t.mi);
          }
  });

  it('uses whole numbers, never a negative step, and keeps each level to its kind of sum', () => {
    for (const level of LEVELS)
      for (let n = 0; n < 60; n++)
        for (let seed = 0; seed < 40; seed++) {
          const e = sumFor(n, level, seed);
          const steps: number[] = [];
          const walk = (x: typeof e): void => {
            steps.push(evaluate(x));
            if ('b' in x) walk(x.b);
            if ('a' in x) walk(x.a);
          };
          walk(e);
          for (const v of steps) expect(Number.isInteger(v) && v >= 0).toBe(true);
          const text = written(e);
          if (level === 'easy') expect(text).toMatch(/^\d+ [+−×] \d+$/);
          if (level === 'hard') expect(text).toMatch(/[√²³!]/);
          expect(text.length).toBeLessThanOrEqual({ easy: 7, medium: 12, hard: 12 }[level]);
        }
  });

  it('writes brackets only where they are needed', () => {
    const texts = new Set<string>();
    for (let n = 0; n < 60; n++) for (let seed = 0; seed < 30; seed++) texts.add(written(sumFor(n, 'medium', seed)));
    expect([...texts].some((x) => x.startsWith('('))).toBe(true);
    for (const x of texts) expect(x).not.toMatch(/^\(\d+ [×÷] \d+\)/);
  });

  it('changes every minute, the same on every screen', () => {
    const a = written(equation(at(600), false, 'medium')[1]);
    expect(written(equation(at(600), false, 'medium')[1])).toBe(a);
    const week = new Set(Array.from({ length: 7 }, (_, d) => written(equation(at(600, 0, d + 1), false, 'medium')[1])));
    expect(week.size).toBeGreaterThan(3);
  });

  it('marks the number under a root and the signs after a number', () => {
    expect(tokens({ op: '×', a: { op: '√', a: { op: 'n', v: 49 } }, b: { op: 'n', v: 6 } }).map((x) => x.k)).toEqual(['root', 'rad', 'op', 'num']);
  });
});

describe('fibonacci', () => {
  it('tiles an 8 × 5 rectangle with the five squares', () => {
    const cells = new Set<string>();
    FIB_SQUARES.forEach((q, i) => {
      expect(q.s).toBe(FIB[i]);
      for (let x = q.x; x < q.x + q.s; x++) for (let y = q.y; y < q.y + q.s; y++) cells.add(`${x},${y}`);
    });
    expect(cells.size).toBe(40);
    for (const c of cells) {
      const [x, y] = c.split(',').map(Number);
      expect(x < 8 && y < 5).toBe(true);
    }
  });

  it('reads back to the minute on a 12-hour clock, every minute', () => {
    for (const m of DAY) {
      const t = at(m);
      const f = fibonacci(t, m);
      expect(readFib(f)).toEqual({ hour: t.h % 12 || 12, minute: t.mi });
    }
  });

  it('shows some times more than one way', () => {
    const ways = new Set(Array.from({ length: 30 }, (_, seed) => fibonacci({ h: 5, mi: 25 }, seed).squares.join('')));
    expect(ways.size).toBeGreaterThan(1);
  });
});

describe('numerals', () => {
  it('writes and reads Roman numerals for 0 to 59', () => {
    for (let n = 0; n < 60; n++) expect(readRoman(roman(n))).toBe(n);
    expect([roman(0), roman(4), roman(9), roman(42), roman(49), roman(58)]).toEqual(['N', 'IV', 'IX', 'XLII', 'XLIX', 'LVIII']);
    expect(Math.max(...Array.from({ length: 60 }, (_, n) => roman(n).length))).toBe(7);
  });

  it('writes every hour, minute and second as one Babylonian digit', () => {
    for (let n = 0; n < 60; n++) {
      const d = cuneiform(n);
      expect(d.tens).toBeLessThan(6);
      expect(readCuneiform(d)).toBe(n);
      expect(WEDGE_ROWS[d.ones].reduce((a, b) => a + b, 0)).toBe(d.ones);
    }
  });

  it('writes and reads Maya numerals, highest place on top', () => {
    for (let n = 0; n < 60; n++) {
      const places = maya(n);
      expect(readMaya(places)).toBe(n);
      expect(places.length).toBe(n < 20 ? 1 : 2);
      for (const p of places) expect(p.bars <= 3 && p.dots <= 4).toBe(true);
    }
    expect(maya(0)).toEqual([{ bars: 0, dots: 0 }]);
    expect(maya(42)).toEqual([{ bars: 0, dots: 2 }, { bars: 0, dots: 2 }]);
    expect(maya(59)).toEqual([{ bars: 0, dots: 2 }, { bars: 3, dots: 4 }]);
  });
});

describe('decimal time', () => {
  const SECONDS = Array.from({ length: 86400 / 7 }, (_, i) => i * 7);
  const parts = (sod: number) => at(Math.floor(sod / 60), sod % 60);

  it('reads the percentage back to within one step', () => {
    for (const places of [2, 3])
      for (const sod of SECONDS) {
        const p = percentOf(parts(sod), places);
        const from = readPercent(p);
        expect(from).toBeLessThanOrEqual(sod + 1e-6);
        expect(sod - from).toBeLessThan(864 / 10 ** places);
      }
    expect(percentOf(parts(43200), 2)).toBe('50.00');
    expect(percentOf(parts(86399), 2)).toBe('99.99');
  });

  it('reads decimal time back to the decimal second', () => {
    for (const sod of SECONDS) {
      const d = decimalTime(parts(sod));
      expect(d.h).toBeLessThan(10);
      expect(sod - readDecimal(d)).toBeGreaterThanOrEqual(-1e-6);
      expect(sod - readDecimal(d)).toBeLessThan(0.864);
    }
    expect(decimalTime(parts(43200))).toEqual({ h: 5, m: 0, s: 0 });
  });

  it('counts beats from midnight in Central Europe, the same in every zone', () => {
    const noonUtc = Date.UTC(2026, 11, 22, 12);
    expect(centibeats(noonUtc)).toBe(54166);
    expect(centibeats(Date.UTC(2026, 11, 22, 23))).toBe(0);
    for (let s = 0; s < 86400; s += 13) {
      const ms = Date.UTC(2026, 11, 22) + s * 1000;
      const back = readBeats(centibeats(ms));
      expect((s - back + 86400) % 86400).toBeLessThan(0.864);
    }
  });

  it('agrees with the seconds of the day it starts from', () => {
    expect(secondOfDay({ h: 23, mi: 59, s: 59 })).toBe(86399);
  });
});
