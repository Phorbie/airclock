/**
 * Pure helpers for the faces that draw their own digits and words: seven-segment
 * digits, a 5×7 dot font, binary-coded decimal and the word clock. Only the
 * faces that need them import this module, so it never weighs on the page.
 */
import type { Parts } from './time';

// ---------------------------------------------------------------------------
// Seven segments
// ---------------------------------------------------------------------------

/** Lit segments a–g per digit; ' ' lights none. */
export const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', ' ': '',
};

/** Segment polygons in a 56 × 100 cell. */
export function segmentPaths(w = 56, h = 100, t = 10, gap = 1.6): Record<string, string> {
  const x0 = t / 2, x1 = w - t / 2, y0 = t / 2, ym = h / 2, y1 = h - t / 2, k = t / 2;
  const hz = (yc: number) =>
    [[x0 + gap, yc], [x0 + gap + k, yc - k], [x1 - gap - k, yc - k], [x1 - gap, yc], [x1 - gap - k, yc + k], [x0 + gap + k, yc + k]];
  const vt = (xc: number, a: number, b: number) =>
    [[xc, a + gap], [xc + k, a + gap + k], [xc + k, b - gap - k], [xc, b - gap], [xc - k, b - gap - k], [xc - k, a + gap + k]];
  const pts = (list: number[][]) => list.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(' ');
  return {
    a: pts(hz(y0)), g: pts(hz(ym)), d: pts(hz(y1)),
    f: pts(vt(x0, y0, ym)), b: pts(vt(x1, y0, ym)),
    e: pts(vt(x0, ym, y1)), c: pts(vt(x1, ym, y1)),
  };
}

// ---------------------------------------------------------------------------
// Dot matrix
// ---------------------------------------------------------------------------

/** A 5×7 font: seven rows of five bits, top to bottom. */
const DOTS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
};

export interface Dot { x: number; y: number; on: boolean }

/** Every dot for a line of text, lit or not, with one blank column between glyphs. */
export function dotLine(text: string): { dots: Dot[]; cols: number } {
  const dots: Dot[] = [];
  let x = 0;
  for (const ch of text) {
    const rows = DOTS[ch.toUpperCase()] ?? DOTS[' '];
    const w = rows[0].length;
    rows.forEach((row, y) => {
      for (let i = 0; i < w; i++) dots.push({ x: x + i, y, on: row[i] === '1' });
    });
    x += w + 1;
  }
  return { dots, cols: Math.max(0, x - 1) };
}

// ---------------------------------------------------------------------------
// Binary-coded decimal
// ---------------------------------------------------------------------------

export interface BcdColumn {
  digit: number;
  /** Bits from 8 down to 1; null where the column never needs that bit. */
  bits: (boolean | null)[];
}

/** Columns of a BCD clock: hours, minutes and (optionally) seconds, tens then ones. */
export function bcd(t: Parts, h12: boolean, seconds: boolean): BcdColumn[] {
  const h = h12 ? t.h % 12 || 12 : t.h;
  const pairs: [number, number][] = [[h, h12 ? 1 : 2], [t.mi, 5]];
  if (seconds) pairs.push([t.s, 5]);
  const col = (digit: number, max: number): BcdColumn => ({
    digit,
    bits: [8, 4, 2, 1].map((b) => (b > max ? null : (digit & b) !== 0)),
  });
  return pairs.flatMap(([v, tensMax]) => [col(Math.floor(v / 10), tensMax), col(v % 10, 9)]);
}

// ---------------------------------------------------------------------------
// Word clock
// ---------------------------------------------------------------------------

/** The letter grid: eight rows of thirteen. Filler letters keep the words apart. */
export const WORD_GRID = [
  'ITEISMHALFTEN',
  'QUARTERTWENTY',
  'FIVEZPASTBTOL',
  'ONETWOTHREESX',
  'FOURFIVESIXNA',
  'SEVENEIGHTRKA',
  'NINETENELEVEN',
  'TWELVEPOCLOCK',
];

/** Where each word sits: row, first column, length. */
const AT: Record<string, [number, number, number]> = {
  it: [0, 0, 2], is: [0, 3, 2], half: [0, 6, 4], ten_m: [0, 10, 3],
  quarter: [1, 0, 7], twenty: [1, 7, 6],
  five_m: [2, 0, 4], past: [2, 5, 4], to: [2, 10, 2],
  one: [3, 0, 3], two: [3, 3, 3], three: [3, 6, 5],
  four: [4, 0, 4], five: [4, 4, 4], six: [4, 8, 3],
  seven: [5, 0, 5], eight: [5, 5, 5],
  nine: [6, 0, 4], ten: [6, 4, 3], eleven: [6, 7, 6],
  twelve: [7, 0, 6], oclock: [7, 7, 6],
};

const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];

/** The words a grid lights for a time, in five-minute steps, and the minutes left over (0–4). */
export function gridWords(h: number, mi: number): { words: string[]; extra: number } {
  const step = Math.floor(mi / 5);
  const extra = mi % 5;
  const hour = (n: number) => HOURS[n % 12];
  const words = ['it', 'is'];
  const MIN = ['', 'five_m', 'ten_m', 'quarter', 'twenty', 'twenty five_m', 'half'];
  if (step === 0) words.push(hour(h), 'oclock');
  else if (step <= 6) words.push(...MIN[step].split(' '), 'past', hour(h));
  else words.push(...MIN[12 - step].split(' '), 'to', hour(h + 1));
  return { words, extra };
}

/** Lit cells of the grid as "row:col" keys. */
export function litCells(words: string[]): Set<string> {
  const on = new Set<string>();
  for (const w of words) {
    const [r, c, n] = AT[w];
    for (let i = 0; i < n; i++) on.add(`${r}:${c + i}`);
  }
  return on;
}

const SMALL = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'quarter', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];
const minuteWords = (n: number) => (n <= 20 ? SMALL[n] : 'twenty-' + SMALL[n - 20]);

/** The time to the minute as an English sentence: "It's ten past five", "It's three minutes to six". */
export function sentence(h: number, mi: number): string {
  const hour = (n: number) => HOURS[n % 12];
  if (mi === 0) return `It's ${hour(h)} o'clock`;
  if (mi === 30) return `It's half past ${hour(h)}`;
  const past = mi < 30;
  const n = past ? mi : 60 - mi;
  const unit = n % 5 === 0 || n === 15 ? '' : n === 1 ? ' minute' : ' minutes';
  return `It's ${minuteWords(n)}${unit} ${past ? 'past' : 'to'} ${hour(past ? h : h + 1)}`;
}
