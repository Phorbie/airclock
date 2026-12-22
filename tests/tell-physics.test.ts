import { describe, expect, it } from 'vitest';
import {
  BALLS_TOTAL, RAILS, ballFrame, ballLayout, ballScriptLength, ballsAt, gearPath, nextOf, openings, patchOf, prevOf,
  readBalls, sandStep, shadeAt, trainAt, TRAIN, BEATS,
} from '../src/lib/tell-physics';

const seeded = (seed = 7) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('ball clock', () => {
  it('reads back every minute of twelve hours', () => {
    for (let h = 0; h < 24; h++)
      for (let m = 0; m < 60; m++) {
        const b = ballsAt(h, m);
        expect(b.ones).toBeLessThanOrEqual(4);
        expect(b.fives).toBeLessThanOrEqual(11);
        expect(readBalls(b)).toEqual({ h: h % 12 || 12, m });
      }
  });

  it('steps a minute forward and back, through the hour and past 12', () => {
    for (let h = 1; h <= 12; h++)
      for (let m = 0; m < 60; m++) {
        const b = ballsAt(h, m);
        const n = nextOf(b);
        expect(readBalls(n).m).toBe((m + 1) % 60);
        expect(prevOf(n)).toEqual(b);
      }
    expect(nextOf(ballsAt(12, 59))).toEqual({ ones: 0, fives: 0, hours: 1 });
  });

  it('keeps every ball: rails, lift and reservoir add up', () => {
    for (let m = 0; m < 60; m++) {
      for (const h of [1, 7, 12]) {
        const f = ballLayout(ballsAt(h, m), 0.5);
        const movable = f.balls.filter((x) => !x.fixed).length;
        expect(movable + f.spare).toBe(BALLS_TOTAL);
        expect(f.spare).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('settles on the new state when the change is over, and starts from the old one', () => {
    for (const [h, m] of [[3, 42], [3, 45], [4, 0], [1, 0], [12, 30]] as const) {
      const b = ballsAt(h, m);
      const end = ballScriptLength(prevOf(b));
      const settled = ballLayout(b, (end - 0.001) / 60).balls;
      const last = ballFrame(b, end - 0.001).balls;
      expect(last.length).toBe(settled.length);
      for (const s of settled) expect(Math.min(...last.map((x) => near(x, s)))).toBeLessThan(0.6);
      // At the turn of the minute, the ball that topped the lift starts its hop from there.
      const before = ballFrame(prevOf(b), 59.999).balls;
      const now = ballFrame(b, 0).balls;
      for (const x of before) expect(Math.min(...now.map((y) => near(x, y)))).toBeLessThan(0.6);
    }
  });

  it('runs the whole cascade at the hour, and is still within ten seconds', () => {
    expect(ballScriptLength(ballsAt(3, 41))).toBeLessThan(2);
    expect(ballScriptLength(ballsAt(3, 59))).toBeGreaterThan(ballScriptLength(ballsAt(3, 44)));
    expect(ballScriptLength(ballsAt(12, 59))).toBeLessThan(10);
    // Mid-cascade at 4:00, the fives rail is tipped and balls are on their way down.
    const mid = ballFrame(ballsAt(4, 0), 1.0);
    expect(mid.tilt.some((t) => t > 1)).toBe(true);
    for (const x of mid.balls) expect(x.y).toBeLessThan(140);
  });

  it('never loses a ball during a change', () => {
    for (const [h, m] of [[4, 0], [1, 0], [3, 45]] as const) {
      const b = ballsAt(h, m);
      for (let s = 0; s < 9; s += 0.05) {
        const f = ballFrame(b, s);
        const movable = f.balls.filter((x) => !x.fixed).length;
        expect(movable + f.spare).toBe(BALLS_TOTAL);
        expect(f.spare).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('has room on each rail for the ball that tips it', () => {
    for (const r of RAILS) expect(r.end - r.stop.x).toBeGreaterThan(4.1 * 2 + r.slots * 8.4);
  });
});

describe('falling sand', () => {
  it('falls, stacks and never loses a grain', () => {
    const w = 9, h = 12;
    const sand = new Uint8Array(w * h), solid = new Uint8Array(w * h);
    for (let x = 2; x < 7; x++) sand[x] = 100;
    const rand = seeded();
    for (let t = 0; t < 60; t++) sandStep(sand, solid, w, h, t, rand);
    expect(sand.filter((g) => g).length).toBe(5);
    // All on the floor or on each other.
    for (let i = 0; i < w * h; i++) if (sand[i] && i < (h - 1) * w) expect(sand[i + w] || solid[i + w]).toBeTruthy();
  });

  it('fills a vessel poured from above to the brim, leaving no gaps', () => {
    // A U-shaped vessel: a region of open cells with solid all round it.
    const w = 14, h = 12;
    const region = new Uint8Array(w * h);
    for (let y = 2; y < 11; y++)
      for (let x = 2; x < 12; x++) {
        const inWall = (x >= 5 && x <= 8 && y < 8);
        if (!inWall) region[y * w + x] = 1;
      }
    const solid = region.map((r) => (r ? 0 : 1));
    const sand = new Uint8Array(w * h);
    const tops = openings(region, w, h);
    expect(tops.length).toBeGreaterThan(0);
    const rand = seeded(3);
    for (let t = 0; t < 400; t++) {
      for (const i of tops) if (!sand[i]) sand[i] = shadeAt(i);
      sandStep(sand, solid, w, h, t, rand);
    }
    for (let i = 0; i < w * h; i++) expect(!!sand[i]).toBe(!!region[i]);
  });

  it('gives every cell a stable shade between 1 and 255', () => {
    for (let i = 0; i < 5000; i += 37) {
      expect(shadeAt(i)).toBe(shadeAt(i));
      expect(shadeAt(i)).toBeGreaterThanOrEqual(1);
      expect(shadeAt(i)).toBeLessThanOrEqual(255);
    }
  });
});

describe('movement', () => {
  it('turns the center wheel once an hour and the fourth once a minute', () => {
    const at = (h: number, m: number, s: number) => trainAt(((h * 60 + m) * 60 + s) * 1000);
    expect(at(3, 15, 0).center).toBeCloseTo(90, 6);
    expect(at(3, 42, 30).fourth).toBeCloseTo(180, 6);
    expect(at(3, 42, 45).fourth).toBeCloseTo(270, 6);
    expect(at(3, 0, 0).hour).toBeCloseTo(90, 6);
    expect(at(9, 30, 0).hour).toBeCloseTo(285, 6);
    // The train's ratios multiply to 60: one minute per turn of the fourth wheel.
    expect((TRAIN.center / TRAIN.thirdPinion) * (TRAIN.third / TRAIN.fourthPinion)).toBe(60);
  });

  it('moves the seconds side in five beats a second, half an escape tooth each', () => {
    const a = trainAt(10_000), b = trainAt(10_000 + 1000 / BEATS - 1), c = trainAt(10_000 + 1000 / BEATS);
    expect(b.fourth).toBe(a.fourth);
    expect(c.fourth - a.fourth).toBeCloseTo(360 / 60 / BEATS, 6);
    const step = (((a.escape - c.escape) % 360) + 360) % 360;
    expect(step).toBeCloseTo(360 / TRAIN.escape / 2, 6);
  });

  it('draws a wheel with the right number of teeth', () => {
    const d = gearPath(20, 15);
    expect(d.split('L').length + 0).toBe(15 * 4);
    expect(d.endsWith('Z')).toBe(true);
  });
});

describe('sunlit wall', () => {
  it('puts morning light on the west side, whichever hemisphere', () => {
    // London, sun in the southeast: facing north, west is on the left.
    expect(patchOf(15, 120, 51.5).x).toBeLessThan(0.5);
    expect(patchOf(15, 240, 51.5).x).toBeGreaterThan(0.5);
    // Sydney, sun in the northeast: facing south, west is on the right.
    expect(patchOf(15, 60, -33.9).x).toBeGreaterThan(0.5);
    expect(patchOf(15, 300, -33.9).x).toBeLessThan(0.5);
    // At noon it is in the middle.
    expect(patchOf(40, 180, 51.5).x).toBeCloseTo(0.5, 6);
    expect(patchOf(40, 0, -33.9).x).toBeCloseTo(0.5, 6);
  });

  it('drops lower as the sun climbs, and warms toward the horizon', () => {
    const low = patchOf(5, 200, 40), high = patchOf(60, 200, 40);
    expect(high.y).toBeGreaterThan(low.y);
    expect(low.warm).toBeGreaterThan(high.warm);
    expect(high.warm).toBe(0);
  });

  it('is dark when the sun is down, and fades in through sunrise', () => {
    expect(patchOf(-3, 100, 40).light).toBe(0);
    expect(patchOf(2, 100, 40).light).toBeGreaterThan(0);
    expect(patchOf(2, 100, 40).light).toBeLessThan(patchOf(10, 100, 40).light);
  });
});
