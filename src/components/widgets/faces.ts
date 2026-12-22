/**
 * Clock faces. The plain digital face ships with the page; every other face is
 * its own chunk, loaded the first time a design uses it and kept for later.
 */
import type { Component } from 'svelte';
import type { ClockProps, Place } from '../../lib/schema';
import type { Parts } from '../../lib/time';
import Digital from './Digital.svelte';

/** What every face receives. Faces read the clock options they need from `p`. */
export interface FaceProps {
  t: Parts;
  p: ClockProps;
  /** Seconds are wanted and allowed (not in low power). */
  seconds: boolean;
  h12: boolean;
  lowPower: boolean;
  /** Where the clock is, when known: for faces that follow the sun. */
  place?: Place;
}

type Face = Component<FaceProps>;
type Loader = () => Promise<{ default: Face }>;

const LOADERS: Record<string, Loader> = {
  'digital-motion': () => import('./DigitalMotion.svelte'),
  flip: () => import('./Flip.svelte'),
  segment: () => import('./Segment.svelte'),
  matrix: () => import('./Matrix.svelte'),
  word: () => import('./Word.svelte'),
  binary: () => import('./Binary.svelte'),
  analog: () => import('./Analog.svelte'),
  linear: () => import('./Linear.svelte'),
  skyband: () => import('./tell/SkyBand.svelte'),
  chroma: () => import('./tell/Chroma.svelte'),
  hex: () => import('./tell/Hex.svelte'),
  tally: () => import('./tell/Tally.svelte'),
  minutes: () => import('./tell/Minutes.svelte'),
  equation: () => import('./tell/Equation.svelte'),
  fibonacci: () => import('./tell/Fibonacci.svelte'),
  numerals: () => import('./tell/Numerals.svelte'),
  decimal: () => import('./tell/Decimal.svelte'),
  polygon: () => import('./tell/Polygon.svelte'),
  rose: () => import('./tell/Rose.svelte'),
  sundial: () => import('./tell/Sundial.svelte'),
  candle: () => import('./tell/Candle.svelte'),
  hourglass: () => import('./tell/Hourglass.svelte'),
  incense: () => import('./tell/Incense.svelte'),
  ouroboros: () => import('./tell/Ouroboros.svelte'),
  glyphs: () => import('./tell/Glyphs.svelte'),
  oldhours: () => import('./tell/OldHours.svelte'),
  balls: () => import('./tell/BallClock.svelte'),
  movement: () => import('./tell/Movement.svelte'),
  wall: () => import('./tell/Wall.svelte'),
  orbit: () => import('./Orbit.svelte'),
  constellation: () => import('./Constellation.svelte'),
  eclipse: () => import('./Eclipse.svelte'),
  stardust: () => import('./Stardust.svelte'),
  sand: () => import('./Sand.svelte'),
};

/** Which face to draw: plain digits animate their changes only when asked and allowed. */
export const faceKey = (p: ClockProps, lowPower: boolean): string =>
  p.face === 'digital' && p.change !== 'none' && !lowPower ? 'digital-motion' : p.face;

const loaded = new Map<string, Face>([['digital', Digital as Face]]);

/** The face's component if it is already here. */
export const faceNow = (face: string): Face | undefined => loaded.get(face) ?? (LOADERS[face] ? undefined : loaded.get('digital'));

export async function loadFace(face: string): Promise<Face> {
  const hit = faceNow(face);
  if (hit) return hit;
  const c = (await LOADERS[face]()).default;
  loaded.set(face, c);
  return c;
}
