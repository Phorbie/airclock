/**
 * The stars, read from sky-data.ts: 1,655 stars to magnitude 5 with their
 * colors, the constellation figures and their names, moved from J2000 to the
 * current equinox. Plus the Milky Way's path and the sum that puts a star on
 * a screen as seen from a place and time.
 */
import { STARS, FIGURES, NAMES } from './sky-data';
import { unpack } from './pack';
import { gmst } from '../astro';

const RAD = Math.PI / 180;

export interface Catalog {
  /** Unit vectors toward each star, equatorial (x to the equinox, z to the pole), of date. */
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  mag: Float32Array;
  /** 0 hot blue … 7 cool red. */
  color: Uint8Array;
  figures: number[][];
  names: { name: string; v: [number, number, number]; rank: number }[];
}

/** A unit vector from right ascension and declination, degrees. */
export const unit = (ra: number, dec: number): [number, number, number] => [
  Math.cos(dec * RAD) * Math.cos(ra * RAD),
  Math.cos(dec * RAD) * Math.sin(ra * RAD),
  Math.sin(dec * RAD),
];

/** Precession from J2000 to time t (IAU 1976, to first order: plenty over a century). */
function precess(t: number): (v: [number, number, number]) => [number, number, number] {
  const T = (t / 86400000 - 10957.5) / 36525;
  const zeta = 0.6406161 * T * RAD, z = 0.6406161 * T * RAD, theta = 0.556753 * T * RAD;
  const [cz, sz, cZ, sZ, ct, st] = [Math.cos(zeta), Math.sin(zeta), Math.cos(z), Math.sin(z), Math.cos(theta), Math.sin(theta)];
  const m = [
    [cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st],
    [sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st],
    [st * cz, -st * sz, ct],
  ];
  return ([a, b, c]) => [m[0][0] * a + m[0][1] * b + m[0][2] * c, m[1][0] * a + m[1][1] * b + m[1][2] * c, m[2][0] * a + m[2][1] * b + m[2][2] * c];
}

let cached: Catalog | null = null;

export function catalog(t = Date.now()): Catalog {
  if (cached) return cached;
  const p = precess(t);
  const [raw] = unpack(STARS);
  const n = raw.length / 3;
  const c: Catalog = {
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n),
    mag: new Float32Array(n), color: new Uint8Array(n),
    figures: unpack(FIGURES),
    names: [],
  };
  let ra = 0;
  for (let i = 0; i < n; i++) {
    ra += raw[i * 3];
    const [x, y, z] = p(unit(ra / 20, raw[i * 3 + 1] / 20 - 90));
    c.x[i] = x; c.y[i] = y; c.z[i] = z;
    c.mag[i] = (raw[i * 3 + 2] >> 3) / 10 - 2;
    c.color[i] = raw[i * 3 + 2] & 7;
  }
  c.names = NAMES.split(';').map((row) => {
    const [name, r, d, rank] = row.split(',');
    return { name, v: p(unit(+r, +d)), rank: +rank };
  });
  return (cached = c);
}

/** Star colors by temperature, from blue-white to orange-red, as r,g,b. */
export const STAR_RGB = ['155,176,255', '170,191,255', '202,215,255', '248,247,255', '255,244,234', '255,226,190', '255,204,150', '255,184,130'];

/**
 * The Milky Way's middle line, as unit vectors, every 4° of galactic longitude,
 * each with how bright the band is there (brightest toward Sagittarius and in Cygnus).
 */
export function milkyWay(t = Date.now()): { v: [number, number, number]; glow: number; width: number }[] {
  const p = precess(t);
  // The galactic frame in J2000 equatorial coordinates.
  const ngp = unit(192.85948, 27.12825);
  const center = unit(266.405, -28.936);
  const third: [number, number, number] = [
    ngp[1] * center[2] - ngp[2] * center[1],
    ngp[2] * center[0] - ngp[0] * center[2],
    ngp[0] * center[1] - ngp[1] * center[0],
  ];
  const out = [];
  for (let l = 0; l < 360; l += 4) {
    const cl = Math.cos(l * RAD), sl = Math.sin(l * RAD);
    const v: [number, number, number] = [0, 1, 2].map((k) => center[k] * cl + third[k] * sl) as [number, number, number];
    const toward = Math.cos(l * RAD);
    // Brighter toward the center and in Cygnus (l ≈ 75°), dimmer toward the anticenter.
    const glow = 0.35 + 0.45 * Math.max(0, toward) ** 2 + 0.2 * Math.exp(-(((l - 75) / 25) ** 2)) + 0.05 * Math.sin(l * 0.37);
    out.push({ v: p(v), glow, width: 7 + 6 * Math.max(0, toward) });
  }
  return out;
}

export interface View {
  /** Compass bearing the view faces, degrees (180 = south). */
  az: number;
  /** Altitude of the view's center, degrees. */
  alt: number;
  /** Degrees across the wider side of the screen. */
  fov: number;
  w: number;
  h: number;
}

/**
 * Turns equatorial unit vectors into screen positions for a place and time:
 * the sky as seen facing `view.az`, through a stereographic lens.
 * Returns null for points behind the viewer.
 */
export function projector(t: number, lat: number, lon: number, view: View) {
  const lst = (gmst(t) + lon) * RAD;
  const sinLat = Math.sin(lat * RAD), cosLat = Math.cos(lat * RAD);
  const az0 = view.az * RAD, alt0 = view.alt * RAD;
  // The view's own axes in the horizon frame (x east, y north, z up).
  const fwd = [Math.sin(az0) * Math.cos(alt0), Math.cos(az0) * Math.cos(alt0), Math.sin(alt0)];
  const right = [Math.cos(az0), -Math.sin(az0), 0];
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  // Stereographic: a point θ from the middle lands 2·tan(θ/2)·scale away; the edge is fov/2 out.
  const scale = Math.max(view.w, view.h) / 4 / Math.tan((view.fov / 4) * RAD);
  const cl = Math.cos(lst), sl = Math.sin(lst);
  return {
    /** Altitude of an equatorial unit vector, degrees. */
    alt(x: number, y: number, z: number) {
      const ex = x * cl + y * sl;
      return Math.asin(Math.max(-1, Math.min(1, ex * cosLat + z * sinLat))) / RAD;
    },
    /** Screen x, y (px) of an equatorial unit vector, or null when behind. */
    at(x: number, y: number, z: number): [number, number] | null {
      // Hour-angle frame: ex toward the meridian, ey toward the west.
      const ex = x * cl + y * sl, ey = x * sl - y * cl;
      // Horizon frame: east, north, up.
      const n = -ex * sinLat + z * cosLat;
      const u = ex * cosLat + z * sinLat;
      const e = -ey;
      const f = e * fwd[0] + n * fwd[1] + u * fwd[2];
      if (f < -0.2) return null;
      const k = scale / (1 + f);
      return [view.w / 2 + (e * right[0] + n * right[1] + u * right[2]) * k * 2, view.h / 2 - (e * up[0] + n * up[1] + u * up[2]) * k * 2];
    },
    /** The equatorial unit vector toward a compass bearing and altitude, degrees. */
    toward(az: number, alt: number): [number, number, number] {
      const e = Math.sin(az * RAD) * Math.cos(alt * RAD), n = Math.cos(az * RAD) * Math.cos(alt * RAD), u = Math.sin(alt * RAD);
      const ex = -n * sinLat + u * cosLat, ey = -e;
      return [ex * cl + ey * sl, ex * sl - ey * cl, n * cosLat + u * sinLat];
    },
    /** Pixels per degree at the middle of the view. */
    perDegree: (scale * RAD),
  };
}
