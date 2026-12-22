/**
 * The arithmetic of the mathematics faces: Equation, Fibonacci, Numerals and
 * Decimal time. As in tell.ts, each turns a time into what its face shows and
 * has a reader that turns that back into the time, so tests can read every
 * minute of a day back from the face (tests/tell-math.test.ts). Pure
 * functions, no DOM.
 */
import type { Parts } from './time';

/** A steady random sequence from a seed, so every screen shows the same thing at the same minute. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

/** Days since 1970 for a date: with the minute, it seeds what a face shows that minute. */
export const dayNumber = (t: Pick<Parts, 'y' | 'mo' | 'd'>) => Math.floor(Date.UTC(t.y, t.mo - 1, t.d) / 864e5);

// ---------------------------------------------------------------------------
// Equation: a sum for the hour and one for the minutes, new every minute
// ---------------------------------------------------------------------------

export type Level = 'easy' | 'medium' | 'hard';

export type Expr =
  | { op: 'n'; v: number }
  | { op: '+' | '−' | '×' | '÷'; a: Expr; b: Expr }
  /** A square root, an exponent or a factorial, always of a plain number. */
  | { op: '√' | '²' | '³' | '!'; a: { op: 'n'; v: number } };

const num = (v: number) => ({ op: 'n', v }) as const;
const bin = (op: '+' | '−' | '×' | '÷', a: Expr, b: Expr): Expr => ({ op, a, b });
const plus = (a: Expr, c: number): Expr => (c === 0 ? a : c > 0 ? bin('+', a, num(c)) : bin('−', a, num(-c)));
const FACT = [1, 1, 2, 6, 24, 120];

export function evaluate(e: Expr): number {
  switch (e.op) {
    case 'n': return e.v;
    case '+': return evaluate(e.a) + evaluate(e.b);
    case '−': return evaluate(e.a) - evaluate(e.b);
    case '×': return evaluate(e.a) * evaluate(e.b);
    case '÷': return evaluate(e.a) / evaluate(e.b);
    case '√': return Math.sqrt(e.a.v);
    case '²': return e.a.v ** 2;
    case '³': return e.a.v ** 3;
    case '!': return FACT[e.a.v];
  }
}

/** A piece of a written sum: a number, an operator, a bracket, a root sign, the number under it, or ², ³, !. */
export interface Tok {
  t: string;
  k: 'num' | 'op' | 'paren' | 'root' | 'rad' | 'post';
}

const PREC: Record<string, number> = { '+': 1, '−': 1, '×': 2, '÷': 2 };

/** A sum as it is written, with only the brackets it needs. */
export function tokens(e: Expr): Tok[] {
  if (e.op === 'n') return [{ t: String(e.v), k: 'num' }];
  if (!('b' in e)) return e.op === '√' ? [{ t: '√', k: 'root' }, { t: String(e.a.v), k: 'rad' }] : [{ t: String(e.a.v), k: 'num' }, { t: e.op, k: 'post' }];
  const p = PREC[e.op];
  const side = (x: Expr, right: boolean): Tok[] => {
    const q = PREC[x.op] ?? 9;
    const inner = tokens(x);
    return q < p || (right && q === p && (e.op === '−' || e.op === '÷')) ? [{ t: '(', k: 'paren' }, ...inner, { t: ')', k: 'paren' }] : inner;
  };
  return [...side(e.a, false), { t: e.op, k: 'op' }, ...side(e.b, true)];
}

/** A sum as text: spaces round + − × ÷, as it reads aloud. */
export const written = (e: Expr) => tokens(e).map((x) => (x.k === 'op' ? ` ${x.t} ` : x.t)).join('');

type Form = (n: number, r: () => number) => Expr | null;

/** The sum gives its answer away when the answer is written in it. */
const givesAway = (e: Expr, n: number) => n > 1 && tokens(e).some((x) => (x.k === 'num' || x.k === 'rad') && +x.t === n);

/** Tries a form several times with fresh numbers; forms say no (null) when their numbers do not fit. */
const tries = (form: Form): Form => (n, r) => {
  for (let i = 0; i < 12; i++) {
    const e = form(n, r);
    if (e && !givesAway(e, n)) return e;
  }
  return null;
};

const FORMS: Record<Level, Form[]> = {
  // One step: 3 + 4, 50 − 8, 6 × 7.
  easy: [
    (n, r) => (n < 2 ? null : ((a) => bin('+', num(a), num(n - a)))(between(r, Math.ceil(n / 5), n - Math.ceil(n / 5)))),
    (n, r) => ((b) => bin('−', num(n + b), num(b)))(between(r, 2, 9)),
    (n, r) => {
      const a = between(r, 2, 9);
      return n % a === 0 && n / a >= 2 && n / a <= 9 ? bin('×', num(a), num(n / a)) : null;
    },
  ],
  // Two steps: 4 × 9 + 6, (2 + 5) × 6, 24 ÷ 4 + 36, 17 + 30 − 5.
  medium: [
    (n, r) => {
      const a = between(r, 2, 9), b = between(r, 2, 9), c = n - a * b;
      return c !== 0 && Math.abs(c) <= 20 ? plus(bin('×', num(a), num(b)), c) : null;
    },
    (n, r) => {
      const c = between(r, 2, 9), q = n / c;
      if (n % c || q < 2) return null;
      if (r() < 0.6) return ((a) => bin('×', bin('+', num(a), num(q - a)), num(c)))(between(r, 1, q - 1));
      return ((b) => bin('×', bin('−', num(q + b), num(b)), num(c)))(between(r, 1, 9));
    },
    (n, r) => {
      const b = between(r, 2, 9), q = between(r, 2, 9), c = n - q;
      return c !== 0 && Math.abs(c) <= 40 ? plus(bin('÷', num(b * q), num(b)), c) : null;
    },
    (n, r) => {
      const c = between(r, 2, 19), a = between(r, Math.ceil((n + c) / 5), n + c - Math.ceil((n + c) / 5)), b = n + c - a;
      return a > 0 && b > 0 ? bin('−', bin('+', num(a), num(b)), num(c)) : null;
    },
  ],
  // Powers, roots and factorials: 3² × 4 + 6, √49 × 6, 4! + 18, 3³ + 15.
  hard: [
    (n, r) => {
      const x = between(r, 2, 9), c = n - x * x;
      return Math.abs(c) <= 25 ? plus({ op: '²', a: num(x) }, c) : null;
    },
    (n, r) => {
      const c = between(r, 2, 9), q = n / c;
      return n % c || q < 2 || q > 12 ? null : bin('×', { op: '√', a: num(q * q) }, num(c));
    },
    (n, r) => {
      const q = between(r, 2, 12), c = n - q;
      return c !== 0 && Math.abs(c) <= 30 ? plus({ op: '√', a: num(q * q) }, c) : null;
    },
    (n, r) => {
      const k = between(r, 3, 4), c = n - FACT[k];
      return Math.abs(c) <= 30 ? plus({ op: '!', a: num(k) }, c) : null;
    },
    (n, r) => {
      const x = between(r, 2, 3), c = n - x ** 3;
      return Math.abs(c) <= 30 ? plus({ op: '³', a: num(x) }, c) : null;
    },
    (n, r) => {
      const x = between(r, 2, 3), b = between(r, 2, 5), c = n - x * x * b;
      return c !== 0 && Math.abs(c) <= 20 ? plus(bin('×', { op: '²', a: num(x) }, num(b)), c) : null;
    },
  ],
};

/** A sum that comes to `n`, at a level, from a seed. */
export function sumFor(n: number, level: Level, seed: number): Expr {
  const r = rng(seed);
  const forms = [...(FORMS[level] ?? FORMS.easy)];
  while (forms.length) {
    const form = forms.splice(Math.floor(r() * forms.length), 1)[0];
    const e = tries(form)(n, r);
    if (e) return e;
  }
  return bin('−', num(n + 5), num(5));
}

/** The two sums a clock shows: the hour's (1 to 12 on a 12-hour clock) and the minutes'. */
export function equation(t: Parts, h12: boolean, level: Level): [hour: Expr, minute: Expr] {
  const seed = (dayNumber(t) * 1440 + t.h * 60 + t.mi) * 2;
  return [sumFor(h12 ? t.h % 12 || 12 : t.h, level, seed), sumFor(t.mi, level, seed + 1)];
}

// ---------------------------------------------------------------------------
// Fibonacci: squares of 1, 1, 2, 3 and 5 add up to the hour and the minutes
// ---------------------------------------------------------------------------

export const FIB = [1, 1, 2, 3, 5] as const;

/** Where each square sits in the 8 × 5 rectangle they tile, in units of the smallest. */
export const FIB_SQUARES = [
  { x: 2, y: 0, s: 1 },
  { x: 2, y: 1, s: 1 },
  { x: 0, y: 0, s: 2 },
  { x: 0, y: 2, s: 3 },
  { x: 3, y: 0, s: 5 },
] as const;

/** What a square counts toward: nothing, the hour, the minutes, or both (bit 1 hour, bit 2 minutes). */
export type FibState = 0 | 1 | 2 | 3;

const fibSum = (st: FibState[], bit: 1 | 2) => st.reduce<number>((n, s, i) => n + (s & bit ? FIB[i] : 0), 0);

export interface Fib {
  squares: FibState[];
  /** Minutes past the five, 0 to 4, shown as dots. */
  dots: number;
}

/**
 * The squares for a time: hour squares add up to the hour (1 to 12), minute
 * squares to the minutes in fives. Most times can be shown several ways; the
 * seed picks one, so the picture changes as the original Fibonacci clocks do.
 */
export function fibonacci(t: Pick<Parts, 'h' | 'mi'>, seed: number): Fib {
  const hour = t.h % 12 || 12, five = Math.floor(t.mi / 5);
  const ways: FibState[][] = [];
  for (let code = 0; code < 1024; code++) {
    const st = FIB.map((_, i) => ((code >> (2 * i)) & 3) as FibState);
    if (fibSum(st, 1) === hour && fibSum(st, 2) === five) ways.push(st);
  }
  return { squares: pick(rng(seed), ways), dots: t.mi % 5 };
}

/** The time squares and dots show: the hour 1 to 12, and minutes past it. */
export const readFib = (f: Fib) => ({ hour: fibSum(f.squares, 1), minute: fibSum(f.squares, 2) * 5 + f.dots });

// ---------------------------------------------------------------------------
// Numerals: Roman, Babylonian (base 60) and Maya (base 20)
// ---------------------------------------------------------------------------

const ROMAN: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

/** A number under 60 in Roman numerals. Zero, which Rome had no numeral for, is N (nulla), as medieval tables wrote it. */
export function roman(n: number): string {
  if (n === 0) return 'N';
  let s = '';
  for (const [v, r] of ROMAN) while (n >= v) (s += r), (n -= v);
  return s;
}

export function readRoman(s: string): number {
  if (s === 'N') return 0;
  const V: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
  let n = 0;
  for (let i = 0; i < s.length; i++) n += V[s[i]] < (V[s[i + 1]] ?? 0) ? -V[s[i]] : V[s[i]];
  return n;
}

/** A Babylonian digit (base 60): corner wedges for the tens, upright wedges for the ones. */
export const cuneiform = (n: number) => ({ tens: Math.floor(n / 10), ones: n % 10 });
export const readCuneiform = (d: { tens: number; ones: number }) => d.tens * 10 + d.ones;

/** How scribes stacked wedges: rows from the top, so seven is four over three. */
export const WEDGE_ROWS: number[][] = [[], [1], [2], [3], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [3, 3, 3]];

export interface MayaDigit {
  /** Bars of five, 0 to 3. */
  bars: number;
  /** Dots of one, 0 to 4. */
  dots: number;
}

/** A number in Maya numerals: base 20, the highest place first (on top); a digit with no bars or dots is the shell, zero. */
export function maya(n: number): MayaDigit[] {
  const places: MayaDigit[] = [];
  do {
    const d = n % 20;
    places.unshift({ bars: Math.floor(d / 5), dots: d % 5 });
    n = Math.floor(n / 20);
  } while (n > 0);
  return places;
}

export const readMaya = (places: MayaDigit[]) => places.reduce((n, d) => n * 20 + d.bars * 5 + d.dots, 0);

// ---------------------------------------------------------------------------
// Decimal time: the day as a percentage, as 10 hours of 100 minutes, as 1,000 beats
// ---------------------------------------------------------------------------

export type Unit = 'percent' | 'decimal' | 'beats' | 'unix';

/** Seconds since midnight. */
export const secondOfDay = (t: Pick<Parts, 'h' | 'mi' | 's'>) => t.h * 3600 + t.mi * 60 + t.s;

/** The share of the day gone, in percent, cut (not rounded) to `places` decimals, as text. */
export function percentOf(t: Pick<Parts, 'h' | 'mi' | 's'>, places: number): string {
  const k = 10 ** places;
  const v = Math.floor((secondOfDay(t) * 100 * k) / 86400);
  return places ? `${Math.floor(v / k)}.${String(v % k).padStart(places, '0')}` : String(v);
}

/** The second of the day a percentage can begin at. */
export const readPercent = (p: string) => (parseFloat(p) * 86400) / 100;

/**
 * French decimal time, as the Republic decreed it in 1793: 10 hours a day,
 * 100 minutes an hour, 100 seconds a minute. A decimal second is 0.864 s.
 */
export function decimalTime(t: Pick<Parts, 'h' | 'mi' | 's'>) {
  const ds = Math.floor((secondOfDay(t) * 100000) / 86400);
  return { h: Math.floor(ds / 10000), m: Math.floor(ds / 100) % 100, s: ds % 100 };
}

/** The second of the day decimal time can begin at. */
export const readDecimal = (d: { h: number; m: number; s: number }) => ((d.h * 10000 + d.m * 100 + d.s) * 86400) / 100000;

/**
 * Beats: the day in 1,000, the same everywhere, counted from midnight in
 * Central Europe without summer time (UTC+1), as Internet time does. In
 * hundredths of a beat (0.864 s).
 */
export const centibeats = (ms: number) => Math.floor(((((Math.floor(ms / 1000) + 3600) % 86400) + 86400) % 86400) * 100000 / 86400);

/** The UTC second of the day hundredths of a beat can begin at. */
export const readBeats = (cb: number) => ((((cb * 86400) / 100000 - 3600) % 86400) + 86400) % 86400;

/** Seconds since the start of 1970, UTC. */
export const unixSeconds = (ms: number) => Math.floor(ms / 1000);
