/**
 * What the weather layer draws: a mood, from the live weather code or a fixed
 * choice. Pure, so it can be tested without a screen.
 */

export interface Mood {
  /** Rain, 0 (none) to 1 (downpour). */
  rain: number;
  /** Snow, 0 to 1. */
  snow: number;
  /** Fog, 0 to 1. */
  fog: number;
  /** Cloud cover, 0 to 1. */
  clouds: number;
  /** Lightning now and then. */
  storm: boolean;
  /** Stars and the moon: a clear-enough night. 0 to 1. */
  stars: number;
  /** Which way and how hard the wind leans the rain and snow: −1 (left) to 1 (right). */
  lean: number;
}

const CALM: Mood = { rain: 0, snow: 0, fog: 0, clouds: 0, storm: false, stars: 0, lean: 0 };

/** The fixed moods offered beside "live", as weather codes. */
export const FIXED: Record<string, { code: number; night?: boolean }> = {
  rain: { code: 63 },
  snow: { code: 73 },
  storm: { code: 95 },
  fog: { code: 45 },
  clouds: { code: 3 },
  stars: { code: 0, night: true },
};

/**
 * The mood for a WMO weather code (as Open-Meteo reports it), day or night,
 * with the wind in km/h blowing from `from` degrees.
 */
export function moodFor(code: number, isDay: boolean, wind = 0, from = 270): Mood {
  const m: Mood = { ...CALM };
  const set = (o: Partial<Mood>) => Object.assign(m, o);
  if (code === 1) set({ clouds: 0.15 });
  else if (code === 2) set({ clouds: 0.4 });
  else if (code === 3) set({ clouds: 0.85 });
  else if (code === 45 || code === 48) set({ fog: 0.8, clouds: 0.5 });
  else if (code >= 51 && code <= 55) set({ rain: 0.15 + (code - 51) * 0.05, clouds: 0.8 });
  else if (code === 56 || code === 57) set({ rain: 0.3, snow: 0.1, clouds: 0.8 });
  else if (code >= 61 && code <= 65) set({ rain: 0.45 + (code - 61) * 0.14, clouds: 0.9 });
  else if (code >= 66 && code <= 69) set({ rain: 0.6, snow: code > 67 ? 0.35 : 0.2, clouds: 0.9 });
  else if (code >= 71 && code <= 75) set({ snow: 0.35 + (code - 71) * 0.16, clouds: 0.9 });
  else if (code === 77) set({ snow: 0.3, clouds: 0.8 });
  else if (code >= 80 && code <= 82) set({ rain: 0.5 + (code - 80) * 0.25, clouds: 0.7 });
  else if (code === 83 || code === 84) set({ rain: 0.5, snow: 0.35, clouds: 0.75 });
  else if (code === 85 || code === 86) set({ snow: code === 85 ? 0.6 : 1, clouds: 0.8 });
  else if (code >= 95) set({ rain: 0.85, clouds: 1, storm: true });
  // Stars where the sky is clear enough to see them.
  if (!isDay && m.clouds < 0.5 && !m.rain && !m.snow && !m.fog) m.stars = 1 - m.clouds * 1.6;
  // The wind's east–west push: from the west (270°) leans everything right.
  const push = -Math.sin((from * Math.PI) / 180);
  m.lean = Math.round(Math.max(-1, Math.min(1, (wind / 45) * push)) * 100) / 100 || 0;
  return m;
}

/** The mood for a design's weather setting, given the latest reading when it follows the weather. */
export function moodOf(
  setting: string,
  reading: { code: number; isDay: boolean; wind?: number; windFrom?: number } | null,
): Mood | null {
  if (setting === 'off') return null;
  if (setting === 'live') return reading ? moodFor(reading.code, reading.isDay, reading.wind, reading.windFrom) : null;
  const f = FIXED[setting];
  if (!f) return null;
  // A fixed mood leans a little, as if in a light breeze.
  return moodFor(f.code, !f.night, 12);
}

/** How many particles a layer of this strength draws on a screen of this size (CSS pixels). */
export function particles(strength: number, w: number, h: number, perMegapixel: number): number {
  return Math.round(strength * perMegapixel * Math.min(2.5, (w * h) / 1e6));
}
