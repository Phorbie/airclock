/**
 * The moon as it looks tonight, painted pixel by pixel: the near side's dark
 * seas (maria) and bright young craters where they really are, light from the
 * sun's side with a soft terminator, the limb a little darker, and the night
 * side faintly lit by the Earth. Plus where the moon is in its month.
 */
import { moonAt, sunLon } from '../astro';

const RAD = Math.PI / 180;

// Seas: selenographic latitude, longitude (east positive), radius in degrees, darkness.
const MARIA: number[][] = [
  [33, -16, 15, 0.5], [28, 17, 10, 0.52], [8, 31, 11, 0.46], [17, 59, 8, 0.52], [-8, 51, 9, 0.4],
  [-15, 35, 6, 0.42], [-21, -17, 10, 0.34], [-24, -39, 6, 0.42], [56, -25, 7, 0.3], [56, 5, 7, 0.32],
  [54, 30, 6, 0.28], [10, -57, 16, 0.44], [30, -52, 12, 0.4], [-5, -45, 10, 0.34], [20, -40, 9, 0.3],
  [13, 4, 4, 0.34], [-10, -23, 5, 0.3], [8, -31, 6, 0.3], [-2, 86, 5, 0.3], [13, 85, 5, 0.3],
  [-46, 86, 7, 0.24], [-40, -60, 6, 0.18], [44, -60, 6, 0.2],
];
// Bright craters: latitude, longitude, radius, brightness.
const BRIGHT: number[][] = [[-43.3, -11.2, 2.2, 0.32], [9.6, -20, 2, 0.22], [8, -38, 1.4, 0.18], [23.7, -47.4, 1.2, 0.3], [-9, 15, 1.6, 0.1]];

/** The moon's place in its month. */
export function phase(t: number) {
  // Elongation: how far the moon stands east of the sun, 0 new, 180 full.
  const e = (((moonAt(t).lon - sunLon(t)) % 360) + 360) % 360;
  return {
    elongation: e,
    lit: (1 - Math.cos(e * RAD)) / 2,
    waxing: e < 180,
  };
}

/** When the moon next reaches an elongation (180 full, 0 new), searching ahead up to 31 days. */
export function next(t: number, target: number): number {
  const off = (x: number) => ((((phase(x).elongation - target) % 360) + 540) % 360) - 180;
  let a = t, fa = off(a);
  for (let b = t + 6 * 3600000; b < t + 31 * 86400000; b += 6 * 3600000) {
    const fb = off(b);
    if (fa < 0 && fb >= 0 && fb - fa < 90) {
      for (let i = 0; i < 30; i++) {
        const m = (a + b) / 2;
        if (off(m) < 0) a = m;
        else b = m;
      }
      return (a + b) / 2;
    }
    a = b;
    fa = fb;
  }
  return t;
}

// A little hashed noise for the surface's grain.
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
}

// The surface's brightness for a picture size and turn: worked out once, then only the light changes.
let albedoKey = '';
let albedoMap: Float32Array | null = null;
function albedo(size: number, turn: number): Float32Array {
  const key = `${size}|${turn}`;
  if (albedoMap && albedoKey === key) return albedoMap;
  const out = new Float32Array(size * size).fill(-1);
  const r = size / 2;
  const ct = Math.cos(turn), st = Math.sin(turn);
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const dx0 = (px + 0.5 - r) / r, dy0 = (r - py - 0.5) / r;
      const d2 = dx0 * dx0 + dy0 * dy0;
      if (d2 > 1.0) continue;
      // Turn the picture: the moon's own frame is x east (right), y north (up).
      const x = dx0 * ct + dy0 * st, y = -dx0 * st + dy0 * ct;
      const z = Math.sqrt(Math.max(0, 1 - d2));
      const lat = Math.asin(y), lon = Math.atan2(x, z);
      let a = 0.8 + (noise(lon * 18, lat * 18) - 0.5) * 0.12 + (noise(lon * 60, lat * 60) - 0.5) * 0.08;
      const sl = Math.sin(lat), cl = Math.cos(lat);
      for (const [mlat, mlon, mr, k] of MARIA) {
        const dd = Math.acos(Math.min(1, sl * Math.sin(mlat * RAD) + cl * Math.cos(mlat * RAD) * Math.cos(lon - mlon * RAD))) / RAD;
        if (dd < mr * 2) a -= k * Math.exp(-((dd / mr) ** 2) * 1.4) * 0.75;
      }
      for (const [blat, blon, br, k] of BRIGHT) {
        const dd = Math.acos(Math.min(1, sl * Math.sin(blat * RAD) + cl * Math.cos(blat * RAD) * Math.cos(lon - blon * RAD))) / RAD;
        if (dd < br * 4) a += k * Math.exp(-((dd / br) ** 2));
      }
      out[py * size + px] = a;
    }
  albedoKey = key;
  albedoMap = out;
  return out;
}

/**
 * Paints the moon into a square ImageData `size` pixels across.
 * `turn` rotates the picture (radians): π for the view from the southern hemisphere.
 * `night` is how opaque the unlit part is: 1 on a dark ground, less on a light one.
 */
export function moonImage(size: number, t: number, turn = 0, tint: [number, number, number] = [236, 232, 222], night = 1): ImageData {
  const img = new ImageData(size, size);
  const map = albedo(size, turn);
  const { elongation, waxing } = phase(t);
  // The sun as seen from the moon: i is the phase angle, 0 at full.
  const i = (180 - elongation) * RAD;
  // A waxing moon is lit on its eastern side: the right, as seen from the north.
  const sx = Math.sin(Math.abs(i)) * (waxing ? 1 : -1), sz = Math.cos(i);
  const r = size / 2;
  const ct = Math.cos(turn), st = Math.sin(turn);
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const a = map[py * size + px];
      if (a < 0) continue;
      const dx0 = (px + 0.5 - r) / r, dy0 = (r - py - 0.5) / r;
      const d2 = dx0 * dx0 + dy0 * dy0;
      const x = dx0 * ct + dy0 * st;
      const z = Math.sqrt(Math.max(0, 1 - d2));
      // Lit by the sun, with a soft edge; the limb a little darker; earthshine on the night side.
      const sun = x * sx + z * sz;
      const day = Math.min(1, Math.max(0, (sun + 0.04) / 0.14));
      const light = day * (0.62 + 0.38 * Math.pow(Math.max(0, sun), 0.35)) * (0.82 + 0.18 * z) + 0.045 * (1 - day);
      const edge = Math.min(1, (1 - Math.sqrt(d2)) * r * 1.2);
      const k = (py * size + px) * 4;
      img.data[k] = tint[0] * a * light;
      img.data[k + 1] = tint[1] * a * light;
      img.data[k + 2] = tint[2] * a * light + 6 * (1 - day);
      img.data[k + 3] = 255 * edge * (day + (1 - day) * night);
    }
  return img;
}
