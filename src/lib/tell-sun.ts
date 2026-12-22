/**
 * The arithmetic of the faces that follow the sun where the clock is: Sundial
 * and Old hours. Kept apart from the drawing so the tests can check them.
 * Angles are degrees; times are milliseconds since 1970.
 */
import { gmst, moonAt, sunAt } from './astro';
import { solarElevation } from './sun';

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

// ---------------------------------------------------------------------------
// Sundial
// ---------------------------------------------------------------------------

/** A body's hour angle: 0 when it is highest, negative before, in (-180, 180]. */
export const hourAngle = (ra: number, t: number, lon: number) => wrap(gmst(t) + lon - ra);

/** The sun's hour angle and declination at t for a longitude. */
export function sunHour(t: number, lon: number): { H: number; dec: number } {
  const s = sunAt(t);
  return { H: hourAngle(s.ra, t, lon), dec: s.dec };
}

/** The moon's, the same way. */
export function moonHour(t: number, lon: number): { H: number; dec: number } {
  const m = moonAt(t);
  return { H: hourAngle(m.ra, t, lon), dec: m.dec };
}

/** Sun time (local apparent solar time) in hours, 0–24, from the sun's hour angle. */
export const sunTime = (H: number) => (((12 + H / 15) % 24) + 24) % 24;
/** The sun's hour angle for a sun time in hours. */
export const sunTimeAngle = (hours: number) => wrap((hours - 12) * 15);

/**
 * The latitude a dial is drawn for. A horizontal dial in the tropics crowds
 * its hour lines round noon, so nearer the equator than 30° it is drawn as
 * one made for 30°; the shadow still falls on the line of the sun's hour.
 */
export const dialLat = (lat: number) => (lat < 0 ? -1 : 1) * Math.max(Math.abs(lat), 30);

/** Where a horizontal dial's hour line for hour angle H lies, clockwise from the noon line. */
export const lineAngle = (H: number, lat: number) => Math.atan2(sin(dialLat(lat)) * sin(H), cos(H)) / RAD;
/** The hour angle an hour line stands for: lineAngle backward. */
export const lineHour = (theta: number, lat: number) => Math.atan2(sin(theta) / sin(dialLat(lat)), cos(theta)) / RAD;

/**
 * The shadow of a triangular gnomon `len` long, rising toward the pole at the
 * dial's latitude, cast by a body at hour angle H and declination dec. Returns
 * the far corner of the shadow (where the gnomon's tip falls) and the foot of
 * the gnomon's upright edge, x to the right and y up the noon line; null when
 * the body is below the horizon where the clock really is.
 */
export function shadow(H: number, dec: number, lat: number, len: number): { tip: { x: number; y: number }; foot: { x: number; y: number } } | null {
  if (sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H) <= 0.002) return null;
  const phi = dialLat(lat);
  const pole = phi < 0 ? -1 : 1;
  const foot = { x: 0, y: len * cos(phi) };
  // Toward the body, east, north and up.
  const e = -cos(dec) * sin(H);
  const n = cos(phi) * sin(dec) - sin(phi) * cos(dec) * cos(H);
  const u = sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(H);
  if (u <= 0.03) {
    // Up, but too low for the dial drawn (in the tropics): a long shadow down the hour line.
    const th = lineAngle(H, lat) * RAD;
    return { tip: { x: 20 * len * Math.sin(th), y: 20 * len * Math.cos(th) }, foot };
  }
  // The gnomon's tip, then where the light past it lands.
  const tipN = pole * len * cos(phi), tipU = len * Math.abs(sin(phi));
  const k = tipU / u;
  const se = -k * e, sn = tipN - k * n;
  return { tip: { x: pole * se, y: pole * sn }, foot };
}

/**
 * The sun's hour angle at sunset (its rim on the horizon) for a declination,
 * where the clock is: the night is beyond it either side of midnight. 180
 * when the sun does not set, 0 when it does not rise.
 */
export function setAngle(dec: number, lat: number): number {
  const c = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
  return c <= -1 ? 180 : c >= 1 ? 0 : Math.acos(c) / RAD;
}

// ---------------------------------------------------------------------------
// Old hours: day and night each in twelve, from sunrise and sunset
// ---------------------------------------------------------------------------

export interface Turn { t: number; up: boolean }

/** Sunrises and sunsets from `from` for `hours`, to within a few seconds. */
export function sunTurns(from: number, hours: number, lat: number, lon: number): Turn[] {
  const f = (u: number) => solarElevation(new Date(u), lat, lon) + 0.833;
  const step = 10 * 60_000;
  const out: Turn[] = [];
  let t0 = from, v0 = f(t0);
  for (let t1 = from + step; t1 <= from + hours * 3600_000; t1 += step) {
    const v1 = f(t1);
    if (v0 < 0 !== v1 < 0) {
      // Two more steps of the secant between the samples.
      let a = t0, b = t1, fa = v0, fb = v1;
      for (let i = 0; i < 2; i++) {
        const m = a + ((b - a) * fa) / (fa - fb);
        const fm = f(m);
        if (fa < 0 === fm < 0) (a = m), (fa = fm);
        else (b = m), (fb = fm);
      }
      out.push({ t: a + ((b - a) * fa) / (fa - fb), up: v1 > v0 });
    }
    t0 = t1;
    v0 = v1;
  }
  return out;
}

export interface OldHour {
  /** In the day (sunrise to sunset), or the night. */
  day: boolean;
  /** Which of the twelve hours of the day or the night, 0–11. */
  index: number;
  /** How far through it, 0–1. */
  frac: number;
  /** When the day or night began and ends. */
  from: number;
  to: number;
  /** The sunrise that began the current day (the one before the night, at night): the planetary day's date. */
  dawn: number;
  /** Where the sun neither rises nor sets today: the hours are then counted from 6 and 18 o'clock. */
  even: boolean;
}

/**
 * The old hour at `now`. `offset` is the clock's zone offset from UTC in ms,
 * for counting from 6 and 18 o'clock where the sun does not rise or set.
 */
export function oldHour(now: number, lat: number, lon: number, offset: number, turns = sunTurns(now - 30 * 3600_000, 60, lat, lon)): OldHour {
  const before = turns.filter((x) => x.t <= now);
  const after = turns.filter((x) => x.t > now);
  const prev = before[before.length - 1], next = after[0];
  if (prev && next && prev.up !== next.up) {
    const day = prev.up;
    const dawn = day ? prev.t : (before.filter((x) => x.up).pop()?.t ?? prev.t - 12 * 3600_000);
    const at = ((now - prev.t) / (next.t - prev.t)) * 12;
    const index = Math.min(11, Math.floor(at));
    return { day, index, frac: at - index, from: prev.t, to: next.t, dawn, even: false };
  }
  // No sunrise or sunset near: count equal hours from 6 and 18 o'clock.
  const local = now + offset;
  const midnight = Math.floor(local / 86400_000) * 86400_000 - offset;
  const six = midnight + 6 * 3600_000, eighteen = midnight + 18 * 3600_000;
  const day = now >= six && now < eighteen;
  const from = day ? six : now < six ? eighteen - 86400_000 : eighteen;
  const at = (now - from) / 3600_000;
  const index = Math.min(11, Math.floor(at));
  return { day, index, frac: at - index, from, to: from + 12 * 3600_000, dawn: day ? six : from - 12 * 3600_000, even: true };
}

/** The planets of the old hours, in the Chaldean order, slowest first. */
export const CHALDEAN = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'] as const;
export type OldPlanet = (typeof CHALDEAN)[number];
/** Each weekday's first hour, Sunday first: the planet the day is named for. */
const DAY_RULER = [3, 6, 2, 5, 1, 4, 0];

/**
 * The planet that rules an hour: the day's own planet for its first hour,
 * then down the Chaldean order, round and round. `hour` counts from sunrise,
 * 0–23 (the night's hours are 12–23).
 */
export const rulerOf = (weekday: number, hour: number): OldPlanet => CHALDEAN[(DAY_RULER[weekday] + hour) % 7];

/** The weekday (0 Sunday) of an instant, in a zone `offset` ms from UTC. */
export const weekdayOf = (t: number, offset: number) => new Date(t + offset).getUTCDay();

/** Japan's temple hours: six of the day from dawn, six of the night from dusk, named by animals and rung by bells. */
export const TEMPLE: { animal: string; sign: string; bells: number }[] = [
  { animal: 'Rabbit', sign: '卯', bells: 6 },
  { animal: 'Dragon', sign: '辰', bells: 5 },
  { animal: 'Snake', sign: '巳', bells: 4 },
  { animal: 'Horse', sign: '午', bells: 9 },
  { animal: 'Goat', sign: '未', bells: 8 },
  { animal: 'Monkey', sign: '申', bells: 7 },
  { animal: 'Rooster', sign: '酉', bells: 6 },
  { animal: 'Dog', sign: '戌', bells: 5 },
  { animal: 'Boar', sign: '亥', bells: 4 },
  { animal: 'Rat', sign: '子', bells: 9 },
  { animal: 'Ox', sign: '丑', bells: 8 },
  { animal: 'Tiger', sign: '寅', bells: 7 },
];
/** Which temple hour: each is two of the twelve old hours. */
export const templeOf = (h: Pick<OldHour, 'day' | 'index'>) => (h.day ? 0 : 6) + Math.floor(h.index / 2);

/**
 * The monastic hours, as the Rule of St Benedict keeps them, by the old hour
 * they are prayed at: counted from sunset, the night's hours 0–11 then the day's 12–23.
 */
export const OFFICES: { name: string; at: number }[] = [
  { name: 'Compline', at: 0 },
  { name: 'Vigils', at: 7 },
  { name: 'Lauds', at: 11 },
  { name: 'Prime', at: 12 },
  { name: 'Terce', at: 14 },
  { name: 'Sext', at: 17 },
  { name: 'None', at: 20 },
  { name: 'Vespers', at: 22 },
];
/** The office last prayed. */
export const officeOf = (h: Pick<OldHour, 'day' | 'index'>) => {
  const at = h.index + (h.day ? 12 : 0);
  return OFFICES.filter((o) => o.at <= at).pop()!;
};

/** 1st, 2nd, 3rd… */
export const ordinal = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
