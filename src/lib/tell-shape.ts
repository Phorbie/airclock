/**
 * The arithmetic of the Geometry and Fantasy faces that need no sky: Polygon,
 * Rose, Candle, Hourglass, Incense, Ouroboros and Glyphs. Kept apart from the
 * drawing so the tests can read every minute back from what a face shows.
 * Angles are degrees clockwise from 12 o'clock; y grows downward, as in SVG.
 */
import type { Parts } from './time';

const RAD = Math.PI / 180;
export interface Pt { x: number; y: number }

/** The hour on a twelve-hour dial, 1–12. */
export const hour12 = (h: number) => h % 12 || 12;

/** A point `r` from the center at `deg` clockwise from straight up. */
export const polar = (r: number, deg: number, cx = 0, cy = 0): Pt => ({ x: cx + r * Math.sin(deg * RAD), y: cy - r * Math.cos(deg * RAD) });

/** How far through the hour, 0–1, seconds included so a picture moves smoothly. */
export const hourGone = (t: Pick<Parts, 'mi' | 's'>) => (t.mi + t.s / 60) / 60;

/** How far through the twelve-hour half of the day, 0–1: 0 at 12 o'clock. */
export const halfGone = (t: Pick<Parts, 'h' | 'mi' | 's'>) => ((t.h % 12) + hourGone(t)) / 12;

/** Points to a path. */
export const pathOf = (pts: Pt[], close = false) =>
  pts.length ? 'M' + pts.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L') + (close ? 'Z' : '') : '';

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** The length of a run of points. */
export const lengthOf = (pts: Pt[]) => pts.reduce((sum, p, i) => (i ? sum + dist(pts[i - 1], p) : 0), 0);

// ---------------------------------------------------------------------------
// Polygon: as many corners as the hour, its outline drawn round by the minutes
// ---------------------------------------------------------------------------

/** The corners of the hour's shape, the first at the top: three for a triangle up to twelve. */
export const corners = (n: number, r: number): Pt[] => Array.from({ length: n }, (_, k) => polar(r, (360 * k) / n));

/**
 * The outline of a shape with n corners as points, from the top corner
 * clockwise, as far as `f` (0–1) of the way round. One corner makes a ring
 * through it and two a lens between them, so even those have an outline to draw.
 */
export function outline(n: number, r: number, f = 1): Pt[] {
  if (n >= 3) {
    const c = corners(n, r);
    const along = f * n;
    const k = Math.min(Math.floor(along), n - 1);
    const a = c[k], b = c[(k + 1) % n];
    const part = along - k;
    return [...c.slice(0, k + 1), { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }];
  }
  // On a fixed grid, so the lens's corners are points of it, then to f exactly.
  const pts: Pt[] = [];
  for (let i = 0; i / 240 < f; i++) pts.push(curvePoint(n, r, i / 240));
  pts.push(curvePoint(n, r, f));
  return pts;
}

/** A point on a ring (one corner) or a lens (two corners), f of the way round. */
function curvePoint(n: number, r: number, f: number): Pt {
  // A ring through the corner at the top.
  if (n === 1) return polar(r, 360 * f);
  // A lens: down the right-hand arc, then up the left.
  const w = 0.55 * r;
  const cx = (w * w - r * r) / (2 * w);
  const rho = w - cx;
  const a0 = Math.atan2(r, -cx);
  const side = f < 0.5 ? 1 : -1;
  const g = f < 0.5 ? f * 2 : (f - 0.5) * 2;
  const a = side > 0 ? -a0 + 2 * a0 * g : a0 - 2 * a0 * g;
  return { x: side * (cx + rho * Math.cos(a)), y: rho * Math.sin(a) };
}

// ---------------------------------------------------------------------------
// Rose: r = |cos(hθ/2)| has as many petals as the hour, drawn by a pen as the minutes go
// ---------------------------------------------------------------------------

/** How far out a rose of `petals` petals reaches at `deg` (0–1). Its first petal points up. */
export const roseReach = (petals: number, deg: number) => Math.abs(Math.cos((petals * deg * RAD) / 2));

/** The rose as points, from the top round to `upTo` degrees. */
export function rose(petals: number, r: number, upTo = 360): Pt[] {
  const steps = Math.max(2, Math.ceil(upTo * 2));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const deg = (upTo * i) / steps;
    return polar(r * roseReach(petals, deg), deg);
  });
}

/** Where each petal's tip points, degrees: one every 360/petals, the first straight up. */
export const petalTips = (petals: number) => Array.from({ length: petals }, (_, k) => (360 * k) / petals);

/** Counts the petals of a rose from its reach, as an eye would: the tips all the way round. */
export function countPetals(reach: (deg: number) => number): number {
  let n = 0;
  for (let i = 0; i < 1440; i++) {
    const d = i / 4;
    const a = reach(d - 0.25), b = reach(d), c = reach(d + 0.25);
    if (b >= a && b > c && b > 0.99) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Candle: twelve rings, burned down one an hour from 12 o'clock
// ---------------------------------------------------------------------------

/** How much of a twelve-hour candle has burned, 0–1: lit at 12, out at the next 12. */
export const burned = halfGone;

/** The time a candle shows, in minutes past 12, to the ten minutes its notches mark. */
export const readCandle = (f: number) => Math.floor(f * 72 + 1e-9) * 10;

// ---------------------------------------------------------------------------
// Hourglass: a cone of sand above and a pile below; it turns on the hour
// ---------------------------------------------------------------------------

/**
 * How high the sand stands in each bulb, as shares of the bulb's height, when
 * a share f of the hour has run through. Each bulb narrows to the neck, so
 * both move slowly while the sand is in the wide part and fast near the neck.
 */
export const sandBelow = (f: number) => 1 - Math.sqrt(1 - f);
export const sandAbove = (f: number) => Math.sqrt(1 - f);
/** The share of the hour gone, from the height of the pile below. */
export const readSand = (below: number) => 1 - (1 - below) ** 2;

// ---------------------------------------------------------------------------
// Incense: a trail of powder in twelve rows, one an hour, burning from the top
// ---------------------------------------------------------------------------

/**
 * A seal of incense: twelve rows `len` long, `gap` apart, joined by
 * half-turns. Each hour burns one row and the half-turns either side of it,
 * so every hour is the same length and the turns fall on the hours.
 */
export function trail(len: number, gap: number) {
  const q = (Math.PI * gap) / 4; // a quarter turn
  const hour = len + 2 * q;
  const end = (k: number) => (k % 2 === 0 ? len : 0);
  const begin = (k: number) => (k % 2 === 0 ? 0 : len);
  /** The point s hours along (0–12). */
  function at(s: number): Pt {
    const k = Math.min(Math.floor(s), 11);
    let d = (s - k) * hour;
    const y = k * gap;
    const r = gap / 2;
    const right = k % 2 === 0;
    if (d < q) {
      // In from the turn before: its center above the start of the row.
      const a = (d / q) * 90;
      const cx = begin(k), cy = y - r;
      const ang = right ? 180 - a : a; // from the turn's far side down to the row
      return { x: cx + r * Math.cos(ang * RAD), y: cy + r * Math.sin(ang * RAD) };
    }
    d -= q;
    if (d <= len) return { x: right ? d : len - d, y };
    d -= len;
    const a = (Math.min(d, q) / q) * 90;
    const cx = end(k), cy = y + r;
    const ang = right ? -90 + a : -90 - a;
    return { x: cx + r * Math.cos(ang * RAD), y: cy + r * Math.sin(ang * RAD) };
  }
  /** The whole trail as one path, its length exactly 12 hours of it. */
  const r = gap / 2;
  let d = `M${-r} ${-r}A${r} ${r} 0 0 0 0 0`;
  for (let k = 0; k < 12; k++) {
    const y = k * gap;
    d += `H${end(k)}`;
    const last = k === 11;
    // The turn after: a half-turn to the next row, or a quarter at the end.
    const sweep = k % 2 === 0 ? 1 : 0;
    const out = k % 2 === 0 ? end(k) + r : end(k) - r;
    d += `A${r} ${r} 0 0 ${sweep} ${out} ${y + r}`;
    if (!last) d += `A${r} ${r} 0 0 ${sweep} ${end(k)} ${y + gap}`;
  }
  return { at, d, hour, total: 12 * hour, turn: (k: number): Pt => ({ x: k % 2 === 0 ? len + r : -r, y: k * gap + r }) };
}

/** Where along the trail the ember is, in hours, 0–12. */
export const emberAt = (t: Pick<Parts, 'h' | 'mi' | 's'>) => halfGone(t) * 12;

/** The time the ember shows, in minutes past 12, to the quarter its beads mark. */
export const readTrail = (s: number) => Math.floor(s * 4 + 1e-9) * 15;

// ---------------------------------------------------------------------------
// Ouroboros: the head is the hour hand; the body is as long as the minutes gone
// ---------------------------------------------------------------------------

/** Where the serpent's head is, degrees round from 12, as an hour hand would point. */
export const headAt = (t: Pick<Parts, 'h' | 'mi' | 's'>) => halfGone(t) * 360;
/** How long the serpent's body is, degrees: six for every minute, so at :59 it almost bites its tail. */
export const bodyOf = (t: Pick<Parts, 'mi' | 's'>) => hourGone(t) * 360;
/** The time a serpent shows, in minutes past 12: the hour by its head, the minutes by its length. */
export function readSerpent(head: number, body: number): number {
  const mi = Math.floor(body / 6 + 1e-9);
  const h = Math.floor((head - body / 12) / 30 + 1e-6 + 12) % 12;
  return h * 60 + mi;
}

// ---------------------------------------------------------------------------
// Glyphs: an invented script, each digit a stave with twigs
// ---------------------------------------------------------------------------

/**
 * Twigs on a stave, worth 1 (upper right), 2 (lower right), 4 (upper left)
 * and 8 (lower left): a digit grows the twigs that add up to it. Zero has no
 * stave: it is a lozenge. Drawn in a box 12 wide and 18 tall, centered on x = 0.
 */
export const TWIGS: [value: number, path: string][] = [
  [1, 'M0 6L5 1.5'],
  [2, 'M0 11L5 15.5'],
  [4, 'M0 6L-5 1.5'],
  [8, 'M0 11L-5 15.5'],
];
export const STAVE = 'M0 0V17';
export const LOZENGE = 'M0 2.5L5 8.5L0 14.5L-5 8.5Z';

/** The strokes of a digit's glyph. */
export const glyph = (d: number): string[] => (d === 0 ? [LOZENGE] : [STAVE, ...TWIGS.filter(([v]) => d & v).map(([, p]) => p)]);

/** Reads a glyph back from its strokes. */
export function readGlyph(strokes: string[]): number {
  if (strokes.includes(LOZENGE)) return 0;
  return TWIGS.reduce((n, [v, p]) => n + (strokes.includes(p) ? v : 0), 0);
}
