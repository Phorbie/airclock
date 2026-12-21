/**
 * Time kept by something other than Earth's sun, for clocks set to it:
 *
 * - Mars: Coordinated Mars Time (MTC), the mean solar time at Mars's prime
 *   meridian, and the Mars Sol Date, after Allison and McEwen (2000) as used by
 *   NASA's Mars24. A sol is 24 Mars hours, 24 h 39 min 35 s of ours.
 * - The stars: local mean sidereal time, the hour angle of the March equinox
 *   at the clock's place. A sidereal day is 23 h 56 min 4 s; a star rises at
 *   the same sidereal time every night.
 *
 * Loaded only by clocks that use one of them.
 */
import type { Parts } from '../time';
import { gmst } from '../astro';

/** TAI − UTC (leap seconds to date) plus TT − TAI, in seconds. */
const TT_UTC = 37 + 32.184;

/** The Mars Sol Date: sols since 29 December 1873, and Mars's mean solar time at 0° (MTC), in hours. */
export function marsTime(t: number): { msd: number; mtc: number } {
  const jdTT = t / 86400000 + 2440587.5 + TT_UTC / 86400;
  const msd = (jdTT - 2451549.5) / 1.0274912517 + 44796.0 - 0.0009626;
  return { msd, mtc: (((msd % 1) + 1) % 1) * 24 };
}

/** Local mean sidereal time at longitude lon (east positive), in hours. */
export const sidereal = (t: number, lon: number) => (((gmst(t) + lon) % 360) + 360) % 360 / 15;

/** Clock parts for a time of day given in hours; the date fields come from `earth`. */
function fromHours(hours: number, earth: Parts): Parts {
  const s = Math.floor(hours * 3600 + 1e-6);
  return { ...earth, h: Math.floor(s / 3600) % 24, mi: Math.floor(s / 60) % 60, s: s % 60 };
}

export type TimeSystem = 'mars' | 'sidereal';

/** What a clock set to `system` shows at `date`. */
export function partsOn(system: TimeSystem, date: Date, earth: Parts, lon: number): Parts {
  const t = date.getTime();
  return fromHours(system === 'mars' ? marsTime(t).mtc : sidereal(t, lon), earth);
}

/** The clock's date line on another world: "Sol 54,912". */
export const solText = (date: Date, locale?: string) => `Sol ${Math.floor(marsTime(date.getTime()).msd).toLocaleString(locale)}`;
