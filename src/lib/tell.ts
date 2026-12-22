/**
 * The arithmetic of the faces that tell time as pictures: each turns a time
 * into the shape it draws, and each has a reader that turns the shape back
 * into the time, so tests can read every minute of a day back from what a
 * face would show (tests/tell.test.ts). Pure functions, no DOM.
 */
import type { Parts } from './time';

/** Minutes since midnight. */
export const minuteOfDay = (t: Pick<Parts, 'h' | 'mi'>) => t.h * 60 + t.mi;

const pad2 = (n: number) => String(n).padStart(2, '0');

// ---------------------------------------------------------------------------
// Linear: tracks that fill like hands going round
// ---------------------------------------------------------------------------

export interface Track {
  name: 'hour' | 'minute' | 'second';
  /** How full, 0 to 1. */
  f: number;
  /** How many units the whole track holds: 12 or 24 hours, 60 minutes or seconds. */
  of: number;
}

/** The tracks for a time. `sec` is the second's fraction, for a sweeping second track. */
export function tracks(t: Parts, h12: boolean, seconds: boolean, sec = t.s): Track[] {
  const of = h12 ? 12 : 24;
  const list: Track[] = [
    { name: 'hour', f: ((t.h % of) + t.mi / 60) / of, of },
    { name: 'minute', f: (t.mi + sec / 60) / 60, of: 60 },
  ];
  if (seconds) list.push({ name: 'second', f: sec / 60, of: 60 });
  return list;
}

/** The time two tracks show, in minutes since midnight (or since 12 on a 12-hour track). */
export function readTracks([hour, minute]: Track[]): number {
  return Math.floor(hour.f * hour.of + 1e-9) * 60 + Math.floor(minute.f * 60 + 1e-9);
}

// ---------------------------------------------------------------------------
// Sky band: the day as one band, midnight to midnight
// ---------------------------------------------------------------------------

/** Where now is along the day, 0 at midnight to 1 at the next. */
export const bandAt = (t: Parts) => (minuteOfDay(t) + t.s / 60) / 1440;

/** The minute of the day at a place along the band. */
export const readBand = (f: number) => Math.floor(f * 1440 + 1e-9);

// ---------------------------------------------------------------------------
// Chroma: the hour as a hue, the minutes as a shade
// ---------------------------------------------------------------------------

/** The color wheel's hue for each hour, 12 o'clock first (red), in OKLCH degrees. */
export const hourHue = (h12: number) => (29 + (h12 % 12) * 30) % 360;

/** The shade step, 0 to 11: five minutes each, deep on the hour to pale before the next. */
export const shadeStep = (mi: number) => Math.floor(mi / 5);

/** Lightness for a shade step. */
export const shadeLight = (step: number) => 0.4 + (step / 11) * 0.47;

/** The color for a time: the hour's hue at the minutes' shade. */
export const chromaColor = (h: number, mi: number) => oklch(shadeLight(shadeStep(mi)), 0.13, hourHue(h));

/** The time a hue and shade show, in minutes since 12 (to five minutes). */
export const readChroma = (hourIndex: number, step: number) => (hourIndex % 12) * 60 + step * 5;

/** Which hour a hue is (the nearest of the twelve). */
export const hueHour = (hue: number) => Math.round((((hue - 29) % 360) + 360) % 360 / 30) % 12;

// ---------------------------------------------------------------------------
// Hex: 10:42:07 is the color #104207
// ---------------------------------------------------------------------------

export const hexOf = (t: Pick<Parts, 'h' | 'mi' | 's'>) => `#${pad2(t.h)}${pad2(t.mi)}${pad2(t.s)}`;

/** Seconds since midnight in a color code. */
export function readHex(code: string): number {
  const [h, m, s] = [1, 3, 5].map((i) => +code.slice(i, i + 2));
  return h * 3600 + m * 60 + s;
}

// ---------------------------------------------------------------------------
// Binary: true binary rows (5 bits of hour, 6 of minutes, 6 of seconds)
// ---------------------------------------------------------------------------

/** A number's bits, most significant first. */
export const bitsOf = (n: number, width: number) => Array.from({ length: width }, (_, i) => ((n >> (width - 1 - i)) & 1) === 1);

/** The number lit bits make. */
export const readBits = (bits: boolean[]) => bits.reduce((n, b) => n * 2 + (b ? 1 : 0), 0);

/** Place values for `width` bits, most significant first. */
export const placeValues = (width: number) => Array.from({ length: width }, (_, i) => 2 ** (width - 1 - i));

export interface BitRow {
  name: 'hour' | 'minute' | 'second';
  value: number;
  bits: boolean[];
}

/** Rows of true binary: the hour in 5 bits (4 on a 12-hour clock), the minutes and seconds in 6. */
export function binaryRows(t: Parts, h12: boolean, seconds: boolean): BitRow[] {
  const h = h12 ? t.h % 12 || 12 : t.h;
  const rows: BitRow[] = [
    { name: 'hour', value: h, bits: bitsOf(h, h12 ? 4 : 5) },
    { name: 'minute', value: t.mi, bits: bitsOf(t.mi, 6) },
  ];
  if (seconds) rows.push({ name: 'second', value: t.s, bits: bitsOf(t.s, 6) });
  return rows;
}

// ---------------------------------------------------------------------------
// Tally: bundles of five, struck through
// ---------------------------------------------------------------------------

export interface Tally {
  /** Whole bundles of five. */
  fives: number;
  /** Strokes left over, 0 to 4. */
  ones: number;
}

export const tally = (n: number): Tally => ({ fives: Math.floor(n / 5), ones: n % 5 });
export const readTally = (t: Tally) => t.fives * 5 + t.ones;

/** The hour a tally counts: 1 to 12 on a 12-hour clock, 0 to 23 otherwise. */
export const tallyHour = (h: number, h12: boolean) => (h12 ? h % 12 || 12 : h);

// ---------------------------------------------------------------------------
// 1,440: a square for every minute of the day, 24 rows of 60
// ---------------------------------------------------------------------------

export const cellOf = (minute: number) => ({ row: Math.floor(minute / 60), col: minute % 60 });
export const readCell = (c: { row: number; col: number }) => c.row * 60 + c.col;

// ---------------------------------------------------------------------------
// Color: OKLCH to sRGB, brought into gamut by lowering the chroma
// ---------------------------------------------------------------------------

function toLinear(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h), b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** An OKLCH color as #rrggbb, its chroma lowered until it fits sRGB. Old browsers read hex. */
export function oklch(l: number, c: number, h: number): string {
  let rgb = toLinear(l, c, h);
  for (let k = c; k > 0 && rgb.some((v) => v < -1e-4 || v > 1 + 1e-4); k -= 0.005) rgb = toLinear(l, k, h);
  return '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, gamma(v))) * 255).toString(16).padStart(2, '0')).join('');
}

/** Relative luminance of #rrggbb, 0 to 1, to choose light or dark text on it. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text that reads on a color: near-black on light colors, white on dark ones. */
export const inkOn = (hex: string) => (luminance(hex) > 0.22 ? '#111114' : '#ffffff');
