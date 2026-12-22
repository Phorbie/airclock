import { describe, expect, it } from 'vitest';
import {
  bodyOf, burned, corners, countPetals, emberAt, glyph, headAt, hour12, lengthOf, outline, petalTips, readCandle,
  readGlyph, readSand, readSerpent, readTrail, rose, roseReach, sandAbove, sandBelow, trail,
} from '../src/lib/tell-shape';
import {
  CHALDEAN, TEMPLE, lineAngle, lineHour, officeOf, oldHour, ordinal, rulerOf, setAngle, shadow, sunHour, sunTime,
  sunTimeAngle, sunTurns, templeOf, weekdayOf,
} from '../src/lib/tell-sun';

/** Every minute of a twelve-hour half day, with a few different seconds. */
const minutes = Array.from({ length: 720 }, (_, m) => ({ h: Math.floor(m / 60), mi: m % 60, s: (m * 7) % 60, m }));
const sameMinute = (m: number) => m;

describe('Polygon', () => {
  it('has as many corners as the hour', () => {
    for (let h = 0; h < 24; h++) expect(corners(hour12(h), 10)).toHaveLength(hour12(h));
  });
  it('draws as much of its outline as the minutes gone, every minute and every shape', () => {
    for (let n = 1; n <= 12; n++) {
      const whole = lengthOf(outline(n, 10, 1));
      for (let mi = 0; mi < 60; mi++) {
        const part = lengthOf(outline(n, 10, mi / 60));
        expect(Math.abs((part / whole) * 60 - mi)).toBeLessThan(0.05);
      }
    }
  });
  it('closes: the whole outline ends where it began', () => {
    for (let n = 1; n <= 12; n++) {
      const o = outline(n, 10, 1);
      expect(Math.hypot(o[0].x - o[o.length - 1].x, o[0].y - o[o.length - 1].y)).toBeLessThan(1e-6);
      expect(o[0].y).toBeCloseTo(-10, 6);
    }
  });
});

describe('Rose', () => {
  it('has as many petals as the hour, every hour', () => {
    for (let h = 1; h <= 12; h++) {
      expect(countPetals((d) => roseReach(h, d))).toBe(h);
      expect(petalTips(h)).toHaveLength(h);
      for (const tip of petalTips(h)) expect(roseReach(h, tip)).toBeCloseTo(1, 9);
    }
  });
  it('closes after a whole turn, and starts with a petal straight up', () => {
    for (let h = 1; h <= 12; h++) {
      const r = rose(h, 10);
      expect(r[0].y).toBeCloseTo(-10, 9);
      expect(r[r.length - 1].x).toBeCloseTo(r[0].x, 6);
      expect(r[r.length - 1].y).toBeCloseTo(r[0].y, 6);
    }
  });
});

describe('Candle', () => {
  it('reads back every minute to the ten minutes its notches mark', () => {
    for (const t of minutes) expect(readCandle(burned(t))).toBe(t.h * 60 + Math.floor(t.mi / 10) * 10);
  });
  it('is whole at 12 and nearly gone at 11:59', () => {
    expect(burned({ h: 12, mi: 0, s: 0 })).toBe(0);
    expect(burned({ h: 23, mi: 59, s: 59 })).toBeGreaterThan(0.99);
  });
});

describe('Hourglass', () => {
  it('reads the minutes back from the pile below', () => {
    for (let mi = 0; mi < 60; mi++) expect(Math.floor(readSand(sandBelow(mi / 60)) * 60 + 1e-9)).toBe(mi);
  });
  it('keeps all the sand: what is above and below adds up to one glass', () => {
    for (let mi = 0; mi <= 60; mi++) {
      const f = mi / 60;
      // Shares of each bulb's area: a cone filled to the top from its point, a cone filled from its wide end.
      const above = sandAbove(f) ** 2;
      const below = 1 - (1 - sandBelow(f)) ** 2;
      expect(above + below).toBeCloseTo(1, 9);
    }
  });
  it('rises slowly where the bulb is wide, so the quarter lines spread toward the neck', () => {
    const q = [0, 0.25, 0.5, 0.75, 1].map(sandBelow);
    for (let i = 1; i < 4; i++) expect(q[i + 1] - q[i]).toBeGreaterThan(q[i] - q[i - 1]);
  });
});

describe('Incense', () => {
  const tr = trail(100, 10);
  it('burns at an even pace along its whole length', () => {
    let len = 0;
    let prev = tr.at(0);
    for (let i = 1; i <= 12 * 400; i++) {
      const p = tr.at(i / 400);
      const step = Math.hypot(p.x - prev.x, p.y - prev.y);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(tr.hour / 400 + 1e-6);
      len += step;
      prev = p;
    }
    expect(len).toBeCloseTo(tr.total, 0);
  });
  it('turns on each hour', () => {
    for (let k = 1; k < 12; k++) {
      const p = tr.at(k), turn = tr.turn(k - 1);
      expect(p.x).toBeCloseTo(turn.x, 6);
      expect(p.y).toBeCloseTo(turn.y, 6);
    }
  });
  it('starts where its path starts', () => {
    const start = tr.at(0);
    const [x, y] = tr.d.slice(1).split('A')[0].split(' ').map(Number);
    expect(start.x).toBeCloseTo(x, 9);
    expect(start.y).toBeCloseTo(y, 9);
  });
  it('reads back every minute to the quarter its beads mark', () => {
    for (const t of minutes) expect(readTrail(emberAt(t))).toBe(t.h * 60 + Math.floor(t.mi / 15) * 15);
  });
});

describe('Ouroboros', () => {
  it('reads every minute back from the head and the length of the body', () => {
    for (const t of minutes) expect(readSerpent(headAt(t), bodyOf(t))).toBe(sameMinute(t.m));
    for (const t of minutes) expect(readSerpent(headAt({ ...t, h: t.h + 12 }), bodyOf(t))).toBe(t.m);
  });
  it('nearly bites its tail at :59', () => {
    expect(bodyOf({ mi: 59, s: 59 })).toBeGreaterThan(359);
    expect(bodyOf({ mi: 0, s: 0 })).toBe(0);
  });
});

describe('Glyphs', () => {
  it('reads every digit back, and no two look the same', () => {
    const seen = new Set<string>();
    for (let d = 0; d < 10; d++) {
      expect(readGlyph(glyph(d))).toBe(d);
      seen.add(glyph(d).join(' '));
    }
    expect(seen.size).toBe(10);
  });
});

describe('Sundial', () => {
  it('reads an hour line back as the hour it stands for, north and south', () => {
    for (const lat of [52, 35, 10, -1, -34, -60]) {
      for (let H = -175; H <= 180; H += 5) expect(lineHour(lineAngle(H, lat), lat)).toBeCloseTo(H, 6);
    }
  });
  it('casts the shadow on the line of the hour, whatever the season', () => {
    for (const lat of [51.5, 40, 5, -33.9]) {
      for (const dec of [-23.4, 0, 23.4]) {
        for (let H = -120; H <= 120; H += 7.5) {
          const s = shadow(H, dec, lat, 10);
          if (!s) continue;
          const theta = (Math.atan2(s.tip.x, s.tip.y) * 180) / Math.PI;
          expect(Math.abs(((theta - lineAngle(H, lat) + 540) % 360) - 180)).toBeLessThan(1e-6);
        }
      }
    }
  });
  it('has no sun shadow at night', () => {
    expect(shadow(180, 0, 45, 10)).toBeNull();
    expect(shadow(0, 0, 45, 10)).not.toBeNull();
  });
  it('runs morning on the left in the north and on the right in the south', () => {
    expect(lineAngle(-45, 50)).toBeLessThan(0);
    expect(lineAngle(-45, -35)).toBeGreaterThan(0);
  });
  it('tells sun time, with the equation of time', () => {
    // Greenwich at noon: the sun is about 14 minutes slow in mid-February and 16 fast in early November.
    const feb = sunTime(sunHour(Date.UTC(2026, 1, 11, 12), 0).H) * 60 - 720;
    const nov = sunTime(sunHour(Date.UTC(2026, 10, 3, 12), 0).H) * 60 - 720;
    expect(feb).toBeCloseTo(-14.2, 0);
    expect(nov).toBeCloseTo(16.4, 0);
    // And a place 15° east is an hour ahead.
    expect(sunTime(sunHour(Date.UTC(2026, 1, 11, 12), 15).H) * 60 - 720 - feb).toBeCloseTo(60, 6);
    expect(sunTimeAngle(sunTime(37))).toBeCloseTo(37, 9);
  });
  it('knows where the sun sets on the dial', () => {
    expect(setAngle(0, 45)).toBeGreaterThan(90);
    expect(setAngle(0, 45)).toBeLessThan(92);
    expect(setAngle(23.4, 52)).toBeGreaterThan(setAngle(-23.4, 52));
    expect(setAngle(23.4, 80)).toBe(180);
    expect(setAngle(-23.4, 80)).toBe(0);
  });
});

describe('Old hours', () => {
  it('follows the Chaldean order, so each day begins with its own planet', () => {
    const names = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    for (let wd = 0; wd < 7; wd++) {
      expect(rulerOf(wd, 0)).toBe(names[wd]);
      expect(rulerOf(wd, 24)).toBe(rulerOf((wd + 1) % 7, 0));
      for (let h = 1; h < 24; h++) {
        expect(CHALDEAN.indexOf(rulerOf(wd, h))).toBe((CHALDEAN.indexOf(rulerOf(wd, h - 1)) + 1) % 7);
      }
    }
  });
  it('finds sunrise and sunset to the minute', () => {
    // London on the longest day of 2026: up at 03:43 UTC, down at 20:21 UTC.
    const turns = sunTurns(Date.UTC(2026, 5, 21, 0), 24, 51.5074, -0.1278);
    expect(turns).toHaveLength(2);
    expect(Math.abs(turns[0].t - Date.UTC(2026, 5, 21, 3, 43))).toBeLessThan(90_000);
    expect(Math.abs(turns[1].t - Date.UTC(2026, 5, 21, 20, 21, 30))).toBeLessThan(90_000);
  });
  it('splits a long summer day into long hours', () => {
    const h = oldHour(Date.UTC(2026, 5, 21, 12), 51.5074, -0.1278, 3600_000);
    expect(h.day).toBe(true);
    expect(h.index).toBe(5);
    expect((h.to - h.from) / 12 / 60_000).toBeGreaterThan(80);
    expect(weekdayOf(h.dawn, 3600_000)).toBe(0);
    // The night after is short, and still belongs to Sunday's planets.
    const n = oldHour(Date.UTC(2026, 5, 21, 23), 51.5074, -0.1278, 3600_000);
    expect(n.day).toBe(false);
    expect((n.to - n.from) / 12 / 60_000).toBeLessThan(40);
    expect(weekdayOf(n.dawn, 3600_000)).toBe(0);
    // Before Monday's sunrise it is still Sunday's night.
    const early = oldHour(Date.UTC(2026, 5, 22, 2), 51.5074, -0.1278, 3600_000);
    expect(early.day).toBe(false);
    expect(weekdayOf(early.dawn, 3600_000)).toBe(0);
  });
  it('counts equal hours from 6 and 18 o\'clock where the sun stays up', () => {
    const h = oldHour(Date.UTC(2026, 5, 21, 10, 30), 69.65, 18.96, 7200_000);
    expect(h.even).toBe(true);
    expect(h.day).toBe(true);
    expect(h.index).toBe(6);
    expect(h.frac).toBeCloseTo(0.5, 6);
  });
  it('names the temple hour by its animal: the Horse at noon, the Rat at midnight', () => {
    expect(TEMPLE[templeOf({ day: true, index: 6 })].animal).toBe('Horse');
    expect(TEMPLE[templeOf({ day: false, index: 6 })].animal).toBe('Rat');
    expect(TEMPLE[templeOf({ day: true, index: 0 })].bells).toBe(6);
    expect(TEMPLE[templeOf({ day: false, index: 11 })].animal).toBe('Tiger');
  });
  it('names the monastic hour last prayed', () => {
    expect(officeOf({ day: true, index: 0 }).name).toBe('Prime');
    expect(officeOf({ day: true, index: 2 }).name).toBe('Terce');
    expect(officeOf({ day: true, index: 5 }).name).toBe('Sext');
    expect(officeOf({ day: true, index: 8 }).name).toBe('None');
    expect(officeOf({ day: true, index: 11 }).name).toBe('Vespers');
    expect(officeOf({ day: false, index: 0 }).name).toBe('Compline');
    expect(officeOf({ day: false, index: 7 }).name).toBe('Vigils');
    expect(officeOf({ day: false, index: 11 }).name).toBe('Lauds');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});
