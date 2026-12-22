/**
 * The arithmetic of the physics faces: a ball clock's rails, falling sand, a
 * watch movement's gear train and sunlight on a wall. Pure functions, no DOM.
 *
 * One rule runs through all of them: the time decides where everything is,
 * and physics only animates the change. A reload, a second screen or a slow
 * TV shows exactly the same picture; low power shows it settled.
 */
import type { Pt } from './tell-shape';

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (k: number) => 1 - (1 - k) * (1 - k);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------------------------------------------------------------------------
// Ball clock: balls on three rails. The ones rail holds up to four (minutes),
// the fives rail up to eleven (five minutes each), the hours rail eleven more
// beside a ball fixed at its end that stands for 1 o'clock. A lift raises one
// ball a minute; when a ball arrives at a full rail the rail tips, its balls
// run back to the reservoir and the new ball drops to the rail below.

export interface Balls {
  /** Balls on the ones rail, 0–4. */
  ones: number;
  /** Balls on the fives rail, 0–11. */
  fives: number;
  /** The hour, 1–12: the fixed ball and the balls beside it. */
  hours: number;
}

export const ballsAt = (h: number, m: number): Balls => ({ ones: m % 5, fives: Math.floor(m / 5), hours: h % 12 || 12 });
export const readBalls = (b: Balls) => ({ h: b.hours, m: b.fives * 5 + b.ones });
const onRails = (b: Balls) => b.ones + b.fives + b.hours - 1;

/** Movable balls in the clock: the most the rails hold, one in the lift, one to spare. */
export const BALLS_TOTAL = 28;

/** Where things are, in the face's viewBox (0 0 166 136). */
export const BALL_R = 4.1;
export const BALL_GAP = 8.4;
export interface Rail { stop: Pt; end: number; slope: number; slots: number }
/** Each rail rises gently to the right from the stop its balls rest against. */
export const RAILS: Rail[] = [
  { stop: { x: 96, y: 34 }, end: 138, slope: 0.055, slots: 4 },
  { stop: { x: 28, y: 66 }, end: 138, slope: 0.055, slots: 11 },
  { stop: { x: 28, y: 98 }, end: 138, slope: 0.055, slots: 12 },
];
export const LIFT = { x: 156, top: 16, bottom: 122 };
const CHUTE = 147;
/** The top of the pile of spare balls in the tray. */
const TRAY = 119;

/** A point `along` units from a rail's stop, a ball's radius above it, with the rail tipped by `tilt` degrees. */
export function onRail(k: number, along: number, tilt = 0): Pt {
  const r = RAILS[k];
  const a = Math.atan(r.slope) - tilt * RAD;
  const ux = Math.cos(a), uy = -Math.sin(a);
  // Up from the rail: perpendicular to it, toward the top of the screen.
  return { x: r.stop.x + ux * along + uy * BALL_R, y: r.stop.y + uy * along - ux * BALL_R };
}
const slotAlong = (i: number) => BALL_R + i * BALL_GAP;
export const railLength = (k: number) => (RAILS[k].end - RAILS[k].stop.x) / Math.cos(Math.atan(RAILS[k].slope));

export interface BallDot { x: number; y: number; o: number; fixed?: boolean }
export interface BallFrame {
  balls: BallDot[];
  /** How far each rail is tipped, degrees clockwise. */
  tilt: [number, number, number];
  /** Balls waiting in the reservoir. */
  spare: number;
}

/** The settled picture of a state, with the lift's ball `rise` (0–1) of the way up. */
export function ballLayout(b: Balls, rise: number): BallFrame {
  const balls: BallDot[] = [];
  for (let i = 0; i < b.ones; i++) balls.push({ ...onRail(0, slotAlong(i)), o: 1 });
  for (let i = 0; i < b.fives; i++) balls.push({ ...onRail(1, slotAlong(i)), o: 1 });
  balls.push({ ...onRail(2, slotAlong(0)), o: 1, fixed: true });
  for (let i = 1; i < b.hours; i++) balls.push({ ...onRail(2, slotAlong(i)), o: 1 });
  balls.push(liftBall(rise));
  return { balls, tilt: [0, 0, 0], spare: BALLS_TOTAL - onRails(b) - 1 };
}

const liftBall = (rise: number): BallDot => ({ x: LIFT.x, y: lerp(LIFT.bottom, LIFT.top, clamp(rise, 0, 1)), o: 1 });

/** The state a minute after, and a minute before. */
export function nextOf(a: Balls): Balls {
  const m = (a.fives * 5 + a.ones + 1) % 60;
  return { ones: m % 5, fives: Math.floor(m / 5), hours: m === 0 ? (a.hours % 12) + 1 : a.hours };
}
export function prevOf(b: Balls): Balls {
  const m = (b.fives * 5 + b.ones + 59) % 60;
  return { ones: m % 5, fives: Math.floor(m / 5), hours: m === 59 ? ((b.hours + 10) % 12) + 1 : b.hours };
}

// The script of one minute's change, in seconds from the start of the minute.
const HOP = 0.4; // the lift's ball hops onto the ones rail
const ROLL = 70; // units a second along a rail
const TIP = 0.3; // a full rail tips, and later rights itself
const DROP = 0.3; // the new ball drops to the rail below
const RUN = 300; // half the acceleration of balls running off a tipped rail
const FALL = 450; // half of gravity's, falling down the chute
const FADE = 0.45; // seconds a falling ball takes to vanish into the reservoir
const TILT = 13;

/** How many rails tip as the clock goes on from `a`: 0, or the ones rail, then fives, then hours. */
const tipsFrom = (a: Balls): number => (a.ones < 4 ? 0 : a.fives < 11 ? 1 : a.hours < 12 ? 2 : 3);
const entry = (k: number) => railLength(k) - BALL_R;
/** Seconds after a rail tips until its last ball has left it. */
const emptied = (k: number) => 0.1 + 11 * 0.025 + Math.sqrt(railLength(k) / RUN);

interface Seg { t0: number; t1: number; at: (q: number, s: number) => BallDot }
interface Script { segs: Seg[]; tipAt: number[]; end: number }

/** A ball running off rail `k` from `a0`, `dt` seconds after it set off: along the rail, then down the chute. */
function runOff(k: number, a0: number, dt: number, tilt: number): BallDot {
  if (dt <= 0) return { ...onRail(k, a0, tilt), o: 1 };
  const along = a0 + RUN * dt * dt;
  const len = railLength(k);
  if (along < len) return { ...onRail(k, along, tilt), o: 1 };
  const tf = dt - Math.sqrt((len - a0) / RUN);
  const edge = onRail(k, len, tilt);
  // It lands on the pile in the tray and fades into it.
  return { x: lerp(edge.x, CHUTE, clamp(tf / 0.18, 0, 1)), y: Math.min(TRAY, edge.y + FALL * tf * tf), o: clamp(1 - tf / FADE, 0, 1) };
}

function tiltAt(k: number, tipAt: number, s: number): number {
  if (!Number.isFinite(tipAt)) return 0;
  return TILT * clamp((s - tipAt) / TIP, 0, 1) * (1 - clamp((s - tipAt - emptied(k)) / TIP, 0, 1));
}

/** The minute's change from `prev`: the new ball's path, when each rail tips, and when all is still again. */
function script(prev: Balls): Script {
  const n = tipsFrom(prev);
  const next = nextOf(prev);
  const segs: Seg[] = [];
  const tipAt = [Infinity, Infinity, Infinity];
  const top = { x: LIFT.x, y: LIFT.top };
  const e0 = onRail(0, entry(0));
  segs.push({ t0: 0, t1: HOP, at: (q) => ({ x: lerp(top.x, e0.x, q), y: lerp(top.y, e0.y, q) - Math.sin(Math.PI * q) * 7, o: 1 }) });
  let t = HOP;
  for (let k = 0; k < 3; k++) {
    const tipping = k < n;
    const target = tipping ? RAILS[k].slots : [next.ones, next.fives, next.hours][k] - 1;
    const a0 = entry(k), a1 = slotAlong(target);
    const dur = (a0 - a1) / ROLL;
    // Rolling from the far end, slowing into its place (or into the queue that tips).
    segs.push({ t0: t, t1: t + dur, at: (q) => ({ ...onRail(k, lerp(a0, a1, tipping ? q : ease(q))), o: 1 }) });
    t += dur;
    if (!tipping) {
      segs.push({ t0: t, t1: Infinity, at: () => ({ ...onRail(k, a1), o: 1 }) });
      break;
    }
    const at = (tipAt[k] = t);
    if (k < 2) {
      // The rail tips under it and it drops to the far end of the rail below.
      const from = onRail(k, a1), to = onRail(k + 1, entry(k + 1));
      segs.push({ t0: t, t1: t + DROP, at: (q) => ({ x: lerp(from.x, to.x, q), y: lerp(from.y, to.y, q * q), o: 1 }) });
      t += DROP;
    } else {
      // Past 12 the hours rail empties too, and the new ball goes back with the rest.
      segs.push({ t0: t, t1: Infinity, at: (_q, s) => runOff(2, a1, s - at, tiltAt(2, at, s)) });
    }
  }
  const end = Math.max(t, ...tipAt.map((x, k) => (Number.isFinite(x) ? x + emptied(k) + TIP + FADE : 0)));
  return { segs, tipAt, end };
}

/** How long the change from `prev` to the next minute takes, in seconds. */
export const ballScriptLength = (prev: Balls) => script(prev).end;

/**
 * The picture `s` seconds into the minute whose state is `b`: the change from
 * the minute before while it lasts, then the settled rails, with the lift's
 * ball rising through the minute.
 */
export function ballFrame(b: Balls, s: number, still = false): BallFrame {
  const prev = prevOf(b);
  const sc = script(prev);
  if (still || s >= sc.end) return ballLayout(b, s / 60);
  const balls: BallDot[] = [];
  const tilt: [number, number, number] = [0, 0, 0];
  const queued = [prev.ones, prev.fives, prev.hours];
  for (let k = 0; k < 3; k++) {
    const at = sc.tipAt[k];
    tilt[k] = tiltAt(k, at, s);
    for (let i = 0; i < queued[k]; i++) {
      const fixed = k === 2 && i === 0;
      if (fixed) balls.push({ ...onRail(2, slotAlong(0)), o: 1, fixed: true });
      // Tipped balls set off from the end nearest the low side first.
      else balls.push(runOff(k, slotAlong(i), s - at - 0.1 - (queued[k] - 1 - i) * 0.025, tilt[k]));
    }
  }
  const seg = sc.segs.find((g) => s >= g.t0 && s < g.t1) ?? sc.segs[sc.segs.length - 1];
  const q = Number.isFinite(seg.t1) ? clamp((s - seg.t0) / (seg.t1 - seg.t0), 0, 1) : 0;
  balls.push(seg.at(q, s));
  balls.push(liftBall(s / 60));
  const shown = balls.filter((x) => x.o > 0);
  return { balls: shown, tilt, spare: BALLS_TOTAL - shown.filter((x) => !x.fixed).length };
}

// ---------------------------------------------------------------------------
// Falling sand: a grid of cells, each empty, solid or a grain (its shade).

/**
 * One step: rows bottom to top, columns in turn left to right and right to
 * left. A grain falls if it can, else slides down a diagonal, else (now and
 * then) along the floor, so a vessel fills level to the brim. Grains never
 * enter solid cells or leave the grid. Returns how many moved.
 */
export function sandStep(sand: Uint8Array, solid: Uint8Array, w: number, h: number, tick: number, rand: () => number, spread = 0.55, marks?: Uint8Array): number {
  let moved = 0;
  const seen = marks ?? new Uint8Array(w);
  const free = (i: number) => sand[i] === 0 && solid[i] === 0;
  for (let y = h - 1; y >= 0; y--) {
    seen.fill(0);
    const ltr = (tick + y) % 2 === 0;
    for (let n = 0; n < w; n++) {
      const x = ltr ? n : w - 1 - n;
      const i = y * w + x;
      const g = sand[i];
      if (!g || seen[x]) continue;
      if (y < h - 1) {
        const below = i + w;
        if (free(below)) {
          sand[below] = g;
          sand[i] = 0;
          moved++;
          continue;
        }
        const first = rand() < 0.5 ? -1 : 1;
        let slid = false;
        for (const dx of [first, -first]) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (free(below + dx) && free(i + dx)) {
            sand[below + dx] = g;
            sand[i] = 0;
            moved++;
            slid = true;
            break;
          }
        }
        if (slid) continue;
      }
      if (rand() < spread) {
        const dx = rand() < 0.5 ? -1 : 1;
        const nx = x + dx;
        // Along the floor only toward a gap: on a level surface grains settle.
        if (nx >= 0 && nx < w && free(i + dx) && y < h - 1 && !free(i + w) && (free(i + dx + w) || (nx + dx >= 0 && nx + dx < w && free(i + 2 * dx)))) {
          sand[i + dx] = g;
          sand[i] = 0;
          seen[nx] = 1;
          moved++;
        }
      }
    }
  }
  return moved;
}

/** Cells of a region with no region cell above them: where sand poured from above gets in. */
export function openings(region: Uint8Array, w: number, h: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (region[i] && (y === 0 || !region[i - w])) out.push(i);
    }
  return out;
}

/** A grain's shade from where it lies: the settled picture is the same on every screen. */
export function shadeAt(i: number): number {
  // An integer hash (mixed both ways), so neighbors share no pattern.
  let h = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return 1 + (((h ^ (h >>> 16)) >>> 0) % 255);
}

// ---------------------------------------------------------------------------
// Movement: a watch movement's train. The center wheel turns once an hour and
// carries the minute hand; the third wheel takes it up 8 times, the fourth
// 7.5 times more (once a minute: the small seconds); the escape wheel turns
// 10 times for each turn of the fourth, a half tooth at each of five beats a
// second. The balance swings at 2.5 hertz.

export const TRAIN = { center: 80, thirdPinion: 10, third: 75, fourthPinion: 10, fourth: 80, escapePinion: 8, escape: 15 };
export const BEATS = 5;

export interface Train { hour: number; center: number; third: number; fourth: number; escape: number; barrel: number }

/** Angles in degrees, clockwise, at `ms` milliseconds into the local day. The seconds side moves in beats. */
export function trainAt(ms: number): Train {
  const beat = Math.floor((ms / 1000) * BEATS) / BEATS;
  const hourS = (ms / 1000) % 3600;
  const center = hourS * 0.1; // 360° an hour
  const third = -center * (TRAIN.center / TRAIN.thirdPinion);
  const fourthTurns = ((beat % 3600) / 3600) * (TRAIN.center / TRAIN.thirdPinion) * (TRAIN.third / TRAIN.fourthPinion);
  const fourth = (fourthTurns % 1) * 360;
  const escape = -(((fourthTurns * (TRAIN.fourth / TRAIN.escapePinion)) % 1) * 360);
  return {
    hour: ((ms / 1000) % 43200) / 120,
    center,
    third: third % 360,
    fourth,
    escape,
    barrel: ((ms / 1000) % 28800) / 80,
  };
}

/** A toothed wheel's outline, centered on 0 0. */
export function gearPath(r: number, teeth: number, depth = r * 0.08): string {
  const root = r - depth;
  const pitch = (Math.PI * 2) / teeth;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const a = i * pitch;
    const pts: [number, number][] = [
      [root, a - pitch * 0.32],
      [r, a - pitch * 0.18],
      [r, a + pitch * 0.18],
      [root, a + pitch * 0.32],
    ];
    for (const [rr, aa] of pts) d += `${d ? 'L' : 'M'}${(Math.sin(aa) * rr).toFixed(2)} ${(-Math.cos(aa) * rr).toFixed(2)}`;
  }
  return d + 'Z';
}

// ---------------------------------------------------------------------------
// Sunlit wall: a patch of light from a window behind you, cast where the sun
// is. You face away from the equator, so the patch crosses the wall the
// opposite way to the sun: morning light lands on the west side. The higher
// the sun, the lower the patch; light low on the horizon is long, amber and
// leans with the light's direction.

export interface Patch {
  /** The patch's middle, as shares of the wall's width and height. */
  x: number;
  y: number;
  /** How far it leans, in degrees. */
  skew: number;
  /** Its brightness, 0–1. */
  light: number;
  /** How warm the light is, 0 (white) to 1 (deep amber). */
  warm: number;
}

/**
 * Where light from a body at `alt`, `az` (degrees; az from north, clockwise)
 * falls, for someone at latitude `lat` facing away from the equator.
 */
export function patchOf(alt: number, az: number, lat: number): Patch {
  // Bearing from the equator's direction: negative before noon (the sun in the east).
  const toward = lat >= 0 ? 180 : 0;
  // Facing away from the equator puts west on the left in the north and on the right in the
  // south, so the same bearing serves both: the patch is on the side away from the sun.
  const off = (((az - toward) % 360) + 540) % 360 - 180;
  const x = 0.5 + clamp(off / 125, -1, 1) * 0.4;
  const y = 0.2 + clamp(alt / 72, 0, 1) * 0.55;
  const light = clamp((alt + 1) / 9, 0, 1) * (1 - 0.35 * clamp((Math.abs(off) - 100) / 60, 0, 1));
  const warm = 1 - clamp(alt / 28, 0, 1);
  return { x, y, skew: clamp(off * 0.35, -38, 38), light, warm };
}
