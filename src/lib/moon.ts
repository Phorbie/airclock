/**
 * The moon's phase, worked out here from the mean synodic month (good to
 * within a day, plenty for a clock). Loaded only with the weather extras.
 */

const SYNODIC = 29.530588853; // days
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon

export interface MoonPhase {
  /** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  cycle: number;
  /** Lit share of the disc, 0 to 1. */
  lit: number;
  name: string;
}

const NAMES: [number, string][] = [
  [0.0339, 'New moon'],
  [0.216, 'Waxing crescent'],
  [0.284, 'First quarter'],
  [0.466, 'Waxing gibbous'],
  [0.534, 'Full moon'],
  [0.716, 'Waning gibbous'],
  [0.784, 'Last quarter'],
  [0.966, 'Waning crescent'],
  [1, 'New moon'],
];

/** The name of a point in the month, 0 new to 1 new again. */
export const phaseName = (cycle: number) => NAMES.find(([end]) => cycle < end)?.[1] ?? 'New moon';

export function moonPhase(t: number): MoonPhase {
  const days = (t - NEW_MOON) / 86400000;
  const cycle = (((days / SYNODIC) % 1) + 1) % 1;
  return {
    cycle,
    lit: (1 - Math.cos(2 * Math.PI * cycle)) / 2,
    name: phaseName(cycle),
  };
}

/**
 * The lit part of a moon of radius r centered on 0,0, as an SVG path, as seen
 * from the northern hemisphere (lit on the right while it waxes).
 */
export function moonPath(cycle: number, r: number): string {
  const k = Math.cos(2 * Math.PI * cycle); // 1 new, -1 full
  const waxing = cycle < 0.5;
  const rx = Math.abs(k) * r;
  const limb = waxing ? 1 : 0;
  const terminator = k > 0 === waxing ? 0 : 1;
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M0 ${-r}A${r} ${r} 0 0 ${limb} 0 ${r}A${f(rx)} ${r} 0 0 ${terminator} 0 ${-r}Z`;
}
