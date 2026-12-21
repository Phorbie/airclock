import { describe, expect, test } from 'vitest';
import { unpack } from '../src/lib/space/pack';
import { catalog, milkyWay, projector, unit } from '../src/lib/space/sky';
import { marsTime, partsOn, sidereal, solText } from '../src/lib/space/times';
import { ALL_PLANETS, helioAt, horizon } from '../src/lib/astro';
import { parts } from '../src/lib/time';

const RAD = Math.PI / 180;

describe('packed data', () => {
  test('varints read back signed numbers in runs', () => {
    // 0 → A, -1 → B, 1 → C, 16 → "g"+"B" (32+0, then 1)
    expect(unpack('ABC.gB')).toEqual([[0, -1, 1], [16]]);
  });

  test('the catalog has the bright stars, with Sirius brightest', () => {
    const c = catalog(Date.UTC(2026, 0, 1));
    expect(c.mag.length).toBeGreaterThan(1600);
    let best = 0;
    for (let i = 0; i < c.mag.length; i++) if (c.mag[i] < c.mag[best]) best = i;
    expect(c.mag[best]).toBeCloseTo(-1.5, 0);
    // Sirius: RA 101.29°, Dec −16.72° (J2000), moved a little by precession.
    const dec = Math.asin(c.z[best]) / RAD;
    const ra = (Math.atan2(c.y[best], c.x[best]) / RAD + 360) % 360;
    expect(dec).toBeCloseTo(-16.8, 0);
    expect(ra).toBeGreaterThan(101.2);
    expect(ra).toBeLessThan(101.8);
    expect(c.figures.length).toBe(150);
    expect(c.figures.flat().every((i) => i >= 0 && i < c.mag.length)).toBe(true);
    expect(c.names.find((n) => n.name === 'Orion')?.rank).toBe(1);
  });

  test('the Milky Way passes through Sagittarius and Cygnus', () => {
    const band = milkyWay(Date.UTC(2026, 0, 1));
    const near = (ra: number, dec: number) => {
      const [x, y, z] = unit(ra, dec);
      return Math.max(...band.map(({ v }) => v[0] * x + v[1] * y + v[2] * z));
    };
    expect(near(266.4, -28.9)).toBeGreaterThan(Math.cos(3 * RAD));
    expect(near(310.4, 45.3)).toBeGreaterThan(Math.cos(6 * RAD)); // Deneb
  });
});

describe('the sky on a screen', () => {
  const t = Date.UTC(2026, 11, 21, 4);
  const [lat, lon] = [40.71, -74.01];
  const view = { az: 180, alt: 30, fov: 100, w: 1600, h: 900 };

  test('agrees with altitude and azimuth', () => {
    const sky = projector(t, lat, lon, view);
    const c = catalog(t);
    let checked = 0;
    for (let i = 0; i < c.mag.length; i += 37) {
      const ra = Math.atan2(c.y[i], c.x[i]) / RAD;
      const dec = Math.asin(c.z[i]) / RAD;
      const h = horizon({ ra, dec }, t, lat, lon);
      expect(sky.alt(c.x[i], c.y[i], c.z[i])).toBeCloseTo(h.alt, 1);
      const at = sky.at(c.x[i], c.y[i], c.z[i]);
      if (!at || Math.abs(((h.az - 180 + 540) % 360) - 180) > 40 || h.alt < 0 || h.alt > 60) continue;
      // Due south is the middle; east is left, west is right; higher is higher up.
      if (h.az < 175) expect(at[0]).toBeLessThan(800);
      if (h.az > 185) expect(at[0]).toBeGreaterThan(800);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  test('the middle of the view lands in the middle, and the edge at the edge', () => {
    // The point due south at 30° altitude, as an equatorial vector at this time and place.
    const sky = projector(t, lat, lon, view);
    let best: [number, number] | null = null, bestD = 1e9;
    for (let ra = 0; ra < 360; ra += 0.25)
      for (let dec = -60; dec < 60; dec += 0.25) {
        const h = horizon({ ra, dec }, t, lat, lon);
        const d = Math.abs(h.alt - 30) + Math.abs(h.az - 180);
        if (d < bestD) (bestD = d), (best = sky.at(...unit(ra, dec)));
      }
    expect(best![0]).toBeCloseTo(800, -1);
    expect(best![1]).toBeCloseTo(450, -1);
    expect(sky.perDegree).toBeGreaterThan(14);
    expect(sky.perDegree).toBeLessThan(17);
  });
});

describe('other clocks', () => {
  test('Mars time matches Mars24 reference points', () => {
    // 6 January 2000, 0h UTC: MSD 44795.9998, MTC 23:59:39 (with that day's leap seconds).
    const a = marsTime(Date.UTC(2000, 0, 6));
    expect(a.msd).toBeCloseTo(44795.9998, 3);
    expect(a.mtc).toBeCloseTo(23.994, 2);
    // Curiosity landed at sol 49269, about 3 pm local at 137.4° E.
    const b = marsTime(Date.UTC(2012, 7, 6, 5, 17, 57));
    expect(Math.floor(b.msd)).toBe(49269);
    expect((b.mtc + 137.4 / 15) % 24).toBeCloseTo(15.05, 1);
    expect(solText(new Date(Date.UTC(2012, 7, 6, 5, 17, 57)), 'en-US')).toBe('Sol 49,269');
  });

  test('sidereal time runs four minutes a day ahead', () => {
    const t = Date.UTC(2026, 11, 21);
    expect(sidereal(t, 0)).toBeCloseTo(5.97, 1);
    const next = sidereal(t + 86400000, 0);
    expect(((next - sidereal(t, 0) + 24) % 24) * 60).toBeCloseTo(3.94, 1);
    // A clock on the stars keeps Earth's date and shows the sidereal hour.
    const d = new Date(t);
    const p = partsOn('sidereal', d, parts(d, 'UTC'), 0);
    expect(p.h).toBe(5);
    expect(p.d).toBe(21);
  });

  test('the planets keep their order out from the sun', () => {
    const t = Date.UTC(2026, 11, 21);
    const r = ALL_PLANETS.map((n) => Math.hypot(...helioAt(n, t)));
    expect(r.every((v, i) => i === 0 || v > r[i - 1])).toBe(true);
    expect(r[7]).toBeGreaterThan(29);
  });
});
