/**
 * The night sky, worked out on the device for the Sky tonight widget: golden
 * hour, moonrise and moonset, the bright planets, meteor showers and eclipses.
 * Low precision on purpose (the moon to about a third of a degree, planets to
 * a fraction of a degree, rise and set times to a few minutes), which is
 * plenty for a clock. Planets use JPL's approximate orbital elements
 * (valid 1800–2050).
 */
import { solarElevation } from './sun';

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const norm = (d: number) => ((d % 360) + 360) % 360;
/** Julian centuries since J2000.0. */
const century = (t: number) => (t / 86400000 - 10957.5) / 36525;

interface Equatorial { ra: number; dec: number }

function toEquatorial(lon: number, lat: number, T: number): Equatorial {
  const e = 23.439291 - 0.0130042 * T;
  const x = cos(lat) * cos(lon);
  const y = cos(e) * cos(lat) * sin(lon) - sin(e) * sin(lat);
  const z = sin(e) * cos(lat) * sin(lon) + cos(e) * sin(lat);
  return { ra: norm(Math.atan2(y, x) / RAD), dec: Math.asin(z) / RAD };
}

/** Greenwich mean sidereal time at t (ms), in degrees. */
export const gmst = (t: number) => norm(280.46061837 + 360.98564736629 * (t / 86400000 - 10957.5));

/** Altitude above the horizon and compass bearing, in degrees. */
export function horizon(eq: Equatorial, t: number, lat: number, lon: number): { alt: number; az: number } {
  const ha = gmst(t) + lon - eq.ra;
  const alt = Math.asin(sin(lat) * sin(eq.dec) + cos(lat) * cos(eq.dec) * cos(ha)) / RAD;
  const az = norm(Math.atan2(sin(ha), cos(ha) * sin(lat) - Math.tan(eq.dec * RAD) * cos(lat)) / RAD + 180);
  return { alt, az };
}

/** Where the moon is (geocentric), and its horizontal parallax, in degrees. */
export function moonAt(t: number): Equatorial & { parallax: number; lon: number } {
  const T = century(t);
  const lon = norm(
    218.32 + 481267.881 * T +
      6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) +
      0.66 * sin(235.7 + 890534.22 * T) + 0.21 * sin(269.9 + 954397.74 * T) -
      0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T),
  );
  const lat =
    5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) -
    0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const parallax =
    0.9508 + 0.0518 * cos(135.0 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) +
    0.0078 * cos(235.7 + 890534.22 * T) + 0.0028 * cos(269.9 + 954397.74 * T);
  return { ...toEquatorial(lon, lat, T), parallax, lon };
}

/** Where the sun is in the sky, and its ecliptic longitude. */
export function sunAt(t: number): Equatorial & { lon: number } {
  const lon = sunLon(t);
  return { ...toEquatorial(lon, 0, century(t)), lon };
}

/** The sun's ecliptic longitude, degrees. */
export function sunLon(t: number): number {
  const d = t / 86400000 - 10957.5;
  const g = 357.529 + 0.98560028 * d;
  return norm(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g));
}

// ---------------------------------------------------------------------------
// Planets
// ---------------------------------------------------------------------------

// a, e, I, L, long. perihelion, long. node; then their rates per century.
const ELEMENTS: Record<string, number[]> = {
  Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  Uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  Neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
};
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
export type Planet = (typeof PLANETS)[number];

/** The eight planets, sun outward. */
export const ALL_PLANETS = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;

/** Heliocentric ecliptic position at time t (ms), in AU. */
export const helioAt = (name: string, t: number) => helio(name, century(t));

/** Heliocentric ecliptic position, in AU. */
function helio(name: string, T: number): [number, number, number] {
  const el = ELEMENTS[name];
  const [a, e, I, L, peri, node] = el.slice(0, 6).map((v, i) => v + el[i + 6] * T);
  const w = peri - node;
  const M = norm(L - peri) * RAD;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x1 = a * (Math.cos(E) - e);
  const y1 = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return [
    (cos(w) * cos(node) - sin(w) * sin(node) * cos(I)) * x1 + (-sin(w) * cos(node) - cos(w) * sin(node) * cos(I)) * y1,
    (cos(w) * sin(node) + sin(w) * cos(node) * cos(I)) * x1 + (-sin(w) * sin(node) + cos(w) * cos(node) * cos(I)) * y1,
    sin(w) * sin(I) * x1 + cos(w) * sin(I) * y1,
  ];
}

/** Where a planet is seen from Earth, and how far it stands from the sun in the sky (degrees). */
export function planetAt(name: Planet, t: number): Equatorial & { elongation: number } {
  const T = century(t);
  const [px, py, pz] = helio(name, T);
  const [ex, ey, ez] = helio('Earth', T);
  const [x, y, z] = [px - ex, py - ey, pz - ez];
  const lon = norm(Math.atan2(y, x) / RAD);
  const lat = Math.atan2(z, Math.hypot(x, y)) / RAD;
  const sl = norm(Math.atan2(-ey, -ex) / RAD);
  const elongation = Math.acos(cos(lat) * cos(lon - sl)) / RAD;
  return { ...toEquatorial(lon, lat, T), elongation };
}

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = (az: number) => COMPASS[Math.round(norm(az) / 45) % 8];

/** Planets well above the horizon at `t` (above 8°), highest first. */
export function planetsUp(t: number, lat: number, lon: number): { name: Planet; alt: number; dir: string }[] {
  return PLANETS.map((name) => {
    const { alt, az } = horizon(planetAt(name, t), t, lat, lon);
    return { name, alt, dir: compass(az) };
  })
    .filter((p) => p.alt > 8)
    .sort((a, b) => b.alt - a.alt);
}

// ---------------------------------------------------------------------------
// Rising, setting and golden hour, by stepping through the next day
// ---------------------------------------------------------------------------

/** Times in the next `hours` when `f` (minus `h0`) crosses zero, upward or downward. */
function crossings(f: (t: number) => number, from: number, hours = 26, stepMin = 10) {
  const out: { t: number; up: boolean }[] = [];
  const step = stepMin * 60_000;
  let t0 = from;
  let v0 = f(t0);
  for (let t1 = from + step; t1 <= from + hours * 3600_000; t1 += step) {
    const v1 = f(t1);
    if ((v0 < 0) !== (v1 < 0)) out.push({ t: t0 + (step * v0) / (v0 - v1), up: v1 > v0 });
    t0 = t1;
    v0 = v1;
  }
  return out;
}

/** The moon's next rise and set after `t`, or null when it does not cross the horizon (polar days). */
export function moonTimes(t: number, lat: number, lon: number): { rise: number | null; set: number | null; up: boolean } {
  const alt = (u: number) => {
    const m = moonAt(u);
    return horizon(m, u, lat, lon).alt - (0.7275 * m.parallax - 0.5667);
  };
  const c = crossings(alt, t);
  return { rise: c.find((x) => x.up)?.t ?? null, set: c.find((x) => !x.up)?.t ?? null, up: alt(t) > 0 };
}

/** The moon's lit share as seen now (0–1), from the sun–moon angle. */
export function moonLit(t: number): number {
  return (1 - cos(moonAt(t).lon - sunLon(t))) / 2;
}

/**
 * The golden hour now or next: while the sun is between 6° above the horizon
 * and 4° below, morning or evening. `now` is true when it has begun.
 */
export function goldenHour(t: number, lat: number, lon: number): { start: number; end: number; now: boolean } | null {
  const el = (u: number) => solarElevation(new Date(u), lat, lon);
  const top = crossings((u) => el(u) - 6, t - 3 * 3600_000, 30, 4);
  const bottom = crossings((u) => el(u) + 4, t - 3 * 3600_000, 30, 4);
  // Edges, in time order: entering the band from above or below, leaving it.
  const edges = [...top.map((c) => ({ t: c.t, into: !c.up })), ...bottom.map((c) => ({ t: c.t, into: c.up }))].sort((a, b) => a.t - b.t);
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i], b = edges[i + 1];
    if (a.into && !b.into && b.t > t) return { start: a.t, end: b.t, now: a.t <= t };
  }
  return null;
}

/** When the sun next sinks 12° below the horizon: properly dark. Null where it does not. */
export function nightfall(t: number, lat: number, lon: number): number | null {
  return crossings((u) => solarElevation(new Date(u), lat, lon) + 12, t, 26, 10).find((c) => !c.up)?.t ?? null;
}

// ---------------------------------------------------------------------------
// Meteor showers and eclipses: tables
// ---------------------------------------------------------------------------

/** Peaks of the main annual showers: month (1–12), day, and the most meteors an hour under a dark sky. */
export const SHOWERS: [string, number, number, number][] = [
  ['Quadrantids', 1, 3, 110],
  ['Lyrids', 4, 22, 18],
  ['Eta Aquariids', 5, 6, 50],
  ['Southern Delta Aquariids', 7, 30, 25],
  ['Perseids', 8, 12, 100],
  ['Draconids', 10, 8, 10],
  ['Orionids', 10, 21, 20],
  ['Leonids', 11, 17, 15],
  ['Geminids', 12, 14, 150],
  ['Ursids', 12, 22, 10],
];

/**
 * The next shower peak from a calendar day (the place's own today), counting
 * one that peaked yesterday. `peak` is noon UTC on the day, to format in UTC.
 */
export function nextShower(today: { y: number; mo: number; d: number }): { name: string; peak: Date; rate: number; days: number } {
  const from = Date.UTC(today.y, today.mo - 1, today.d);
  for (const y of [today.y, today.y + 1]) {
    for (const [name, m, d, rate] of SHOWERS) {
      const days = Math.round((Date.UTC(y, m - 1, d) - from) / 86400000);
      if (days >= -1) return { name, peak: new Date(Date.UTC(y, m - 1, d, 12)), rate, days };
    }
  }
  throw new Error('unreachable');
}

/** Solar eclipses: date, kind, and where the deepest part is seen. */
export const SOLAR: [string, string, string][] = [
  ['2026-02-17', 'Annular', 'Antarctica'],
  ['2026-08-12', 'Total', 'Greenland, Iceland, Spain'],
  ['2027-02-06', 'Annular', 'Chile, Argentina, West Africa'],
  ['2027-08-02', 'Total', 'Spain, North Africa, Egypt, Arabia'],
  ['2028-01-26', 'Annular', 'Ecuador, Peru, Brazil, Spain, Portugal'],
  ['2028-07-22', 'Total', 'Australia, New Zealand'],
  ['2029-01-14', 'Partial', 'North America'],
  ['2029-06-12', 'Partial', 'the Arctic, Scandinavia'],
  ['2029-07-11', 'Partial', 'southern South America'],
  ['2029-12-05', 'Partial', 'southern South America'],
  ['2030-06-01', 'Annular', 'North Africa, Greece, Turkey, Russia'],
  ['2030-11-25', 'Total', 'southern Africa, Australia'],
  ['2031-05-21', 'Annular', 'Central Africa, India, Southeast Asia'],
  ['2031-11-14', 'Hybrid', 'the Pacific, Panama'],
  ['2032-05-09', 'Annular', 'the South Atlantic'],
  ['2032-11-03', 'Partial', 'Asia'],
  ['2033-03-30', 'Total', 'Alaska, eastern Russia'],
  ['2033-09-23', 'Partial', 'southern South America'],
  ['2034-03-20', 'Total', 'Central Africa, the Middle East, Asia'],
  ['2034-09-12', 'Annular', 'Chile, Argentina, Bolivia'],
  ['2035-03-09', 'Annular', 'New Zealand, the Pacific'],
  ['2035-09-02', 'Total', 'China, Korea, Japan'],
];

/** Lunar eclipses (umbral: total and partial), at greatest eclipse, UTC. */
export const LUNAR: [string, string][] = [
  ['2026-03-03T11:33Z', 'Total'],
  ['2026-08-28T04:13Z', 'Partial'],
  ['2028-01-12T04:13Z', 'Partial'],
  ['2028-07-06T18:19Z', 'Partial'],
  ['2028-12-31T16:52Z', 'Total'],
  ['2029-06-26T03:22Z', 'Total'],
  ['2029-12-20T22:42Z', 'Total'],
  ['2030-06-15T18:33Z', 'Partial'],
  ['2032-04-25T15:13Z', 'Total'],
  ['2032-10-18T19:02Z', 'Total'],
  ['2033-04-14T19:12Z', 'Total'],
  ['2033-10-08T10:55Z', 'Total'],
  ['2034-09-28T02:46Z', 'Partial'],
  ['2035-08-19T01:11Z', 'Partial'],
];

export interface Eclipse { at: Date; kind: string; body: 'sun' | 'moon'; where: string; here: boolean }

/**
 * The next eclipse worth looking up for: the next lunar one this place can
 * see (the moon above the horizon at its middle), or the next solar one,
 * whichever comes first.
 */
export function nextEclipse(t: number, lat: number, lon: number): Eclipse | null {
  const lunar = LUNAR.map(([d, kind]) => ({ at: new Date(d), kind }))
    .filter((e) => e.at.getTime() > t - 3 * 3600_000)
    .map((e) => ({ ...e, body: 'moon' as const, where: '', here: horizon(moonAt(e.at.getTime()), e.at.getTime(), lat, lon).alt > 0 }))
    .find((e) => e.here);
  const solar = SOLAR.map(([d, kind, where]) => ({ at: new Date(d + 'T12:00Z'), kind, body: 'sun' as const, where, here: false })).find(
    (e) => e.at.getTime() > t - 12 * 3600_000,
  );
  if (!lunar) return solar ?? null;
  if (!solar) return lunar;
  return lunar.at < solar.at ? lunar : solar;
}
