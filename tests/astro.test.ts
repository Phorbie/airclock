import { describe, expect, it } from 'vitest';
import { LUNAR, SOLAR, compass, goldenHour, moonAt, moonLit, moonTimes, nextEclipse, nextShower, nightfall, planetAt, planetsUp } from '../src/lib/astro';
import { moonPhase } from '../src/lib/moon';
import { solarElevation } from '../src/lib/sun';

const T = (s: string) => new Date(s).getTime();
const NYC = { lat: 40.71, lon: -74.01 };

describe('the night sky', () => {
  it('puts planets opposite the sun at their known oppositions', () => {
    expect(planetAt('Jupiter', T('2026-01-10T12:00Z')).elongation).toBeGreaterThan(175);
    expect(planetAt('Saturn', T('2026-10-04T12:00Z')).elongation).toBeGreaterThan(175);
    expect(planetAt('Mars', T('2027-02-19T12:00Z')).elongation).toBeGreaterThan(170);
  });

  it('keeps Mercury and Venus near the sun all year', () => {
    for (let d = 0; d < 730; d += 5) {
      const t = T('2026-01-01T00:00Z') + d * 86400000;
      expect(planetAt('Mercury', t).elongation).toBeLessThan(29);
      expect(planetAt('Venus', t).elongation).toBeLessThan(48);
    }
  });

  it('agrees with the phase table: full at every lunar eclipse, new at every solar one', () => {
    for (const [d] of LUNAR) {
      expect(moonLit(T(d))).toBeGreaterThan(0.97);
      expect(Math.abs(moonPhase(T(d)).cycle - 0.5)).toBeLessThan(0.04);
    }
    for (const [d] of SOLAR) {
      const c = moonPhase(T(d + 'T12:00Z')).cycle;
      expect(Math.min(c, 1 - c)).toBeLessThan(0.04);
    }
  });

  it('rises and sets the moon about 50 minutes later each day', () => {
    const a = moonTimes(T('2026-12-21T05:00Z'), NYC.lat, NYC.lon);
    const b = moonTimes(a.rise! + 3600_000, NYC.lat, NYC.lon);
    const later = (b.rise! - a.rise!) / 60_000 - 24 * 60;
    expect(later).toBeGreaterThan(25);
    expect(later).toBeLessThan(75);
    // At rise the moon sits on the horizon.
    const m = moonAt(a.rise!);
    expect(m.dec).toBeGreaterThan(-30);
    expect(m.dec).toBeLessThan(30);
  });

  it('finds the golden hour around sunset, with the sun between 6° and −4°', () => {
    const g = goldenHour(T('2026-12-21T17:00Z'), NYC.lat, NYC.lon)!; // noon in New York
    expect(g.now).toBe(false);
    const mid = (g.start + g.end) / 2;
    const el = solarElevation(new Date(mid), NYC.lat, NYC.lon);
    expect(el).toBeLessThan(6);
    expect(el).toBeGreaterThan(-4);
    expect(new Date(g.start).getUTCHours()).toBe(20); // about 3:50 PM in New York in December
    expect((g.end - g.start) / 60_000).toBeGreaterThan(40);
    expect((g.end - g.start) / 60_000).toBeLessThan(80);
    expect(goldenHour(g.start + 60_000, NYC.lat, NYC.lon)!.now).toBe(true);
  });

  it('knows when it is properly dark', () => {
    const t = nightfall(T('2026-12-21T17:00Z'), NYC.lat, NYC.lon)!;
    expect(new Date(t).getUTCHours()).toBe(22); // about 5:40 PM in New York
    expect(nightfall(T('2026-06-21T12:00Z'), 69.6, 18.9)).toBeNull(); // Tromsø, midnight sun
  });

  it('lists planets above the horizon, highest first', () => {
    const up = planetsUp(T('2026-12-22T02:00Z'), NYC.lat, NYC.lon);
    for (let i = 1; i < up.length; i++) expect(up[i - 1].alt).toBeGreaterThanOrEqual(up[i].alt);
    for (const p of up) expect(p.alt).toBeGreaterThan(8);
    expect(compass(0)).toBe('N');
    expect(compass(100)).toBe('E');
    expect(compass(350)).toBe('N');
  });

  it('names the next meteor shower', () => {
    expect(nextShower({ y: 2026, mo: 12, d: 21 })).toMatchObject({ name: 'Ursids', days: 1 });
    expect(nextShower({ y: 2026, mo: 12, d: 23 })).toMatchObject({ name: 'Ursids', days: -1 });
    expect(nextShower({ y: 2026, mo: 12, d: 25 })).toMatchObject({ name: 'Quadrantids', days: 9 });
    expect(nextShower({ y: 2027, mo: 8, d: 10 }).peak.toISOString()).toBe('2027-08-12T12:00:00.000Z');
  });

  it('finds the next eclipse, and whether a lunar one is seen here', () => {
    const e = nextEclipse(T('2026-12-21T12:00Z'), NYC.lat, NYC.lon)!;
    expect(e).toMatchObject({ body: 'sun', kind: 'Annular' });
    expect(e.at.toISOString().slice(0, 10)).toBe('2027-02-06');
    // The total lunar eclipse of 3 March 2026 (11:33 UTC) is seen from the Americas' west, not from Europe.
    expect(nextEclipse(T('2026-03-01T00:00Z'), 34, -118)).toMatchObject({ body: 'moon', here: true });
    expect(nextEclipse(T('2026-03-01T00:00Z'), 51.5, 0)?.body).toBe('sun');
  });
});
