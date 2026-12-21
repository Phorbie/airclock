/**
 * The solar system, now: the eight planets at their true heliocentric
 * longitudes, on evenly spaced orbits (true distances would crowd the inner
 * planets into the sun), lit from the sun's side, seen from above or from a
 * little above the plane. The Earth's moon goes round the Earth.
 */
import { ALL_PLANETS, helioAt, moonAt } from '../astro';

const RAD = Math.PI / 180;

const LOOKS: Record<string, { color: string; size: number }> = {
  Mercury: { color: '#a9a39c', size: 0.42 },
  Venus: { color: '#e6cf9c', size: 0.66 },
  Earth: { color: '#5b93e6', size: 0.7 },
  Mars: { color: '#d4673e', size: 0.52 },
  Jupiter: { color: '#d9b48c', size: 1.3 },
  Saturn: { color: '#e2cb8e', size: 1.08 },
  Uranus: { color: '#9fd9df', size: 0.86 },
  Neptune: { color: '#5577e6', size: 0.84 },
};

export interface OrreryColors {
  ink: string;
  muted: string;
  accent: string;
}

export interface OrreryView {
  /** 0 seen from straight above; up to about 0.8, seen from just above the plane. */
  tilt: number;
  /** Only Mercury to Mars. */
  inner: boolean;
  names: boolean;
  /** Middle of the system, as fractions of the canvas. */
  cx?: number;
  cy?: number;
  /** Outer orbit's radius as a fraction of what fits. */
  reach?: number;
  /** Turns the whole system (radians), for a slowly circling view. */
  spin?: number;
  dpr: number;
  font: string;
}

/** Shades a color toward black (k < 0) or white (k > 0). */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k));
  return `rgb(${ch.join(',')})`;
}

export function drawOrrery(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, c: OrreryColors, v: OrreryView) {
  const names = v.inner ? ALL_PLANETS.slice(0, 4) : ALL_PLANETS;
  const squash = Math.cos(v.tilt * (Math.PI / 2) * 0.92);
  const cx = w * (v.cx ?? 0.5), cy = h * (v.cy ?? 0.5);
  const fit = Math.min(cx, w - cx, Math.min(cy, h - cy) / squash) * (v.reach ?? (v.names ? 0.88 : 0.92));
  const R = Math.max(10, fit);
  const sunR = R * (v.inner ? 0.12 : 0.085);
  const first = sunR * (v.inner ? 2.3 : 1.9);
  const ring = (i: number) => first + (R - first) * (i / (names.length - 1));
  const base = R * (v.inner ? 0.06 : 0.042);

  // The sun's glow and orbits first.
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, sunR * 4.5);
  glow.addColorStop(0, 'rgba(255,190,90,0.5)');
  glow.addColorStop(0.35, 'rgba(255,160,60,0.16)');
  glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - sunR * 5, cy - sunR * 5, sunR * 10, sunR * 10);

  ctx.lineWidth = v.dpr;
  names.forEach((n, i) => {
    ctx.strokeStyle = n === 'Earth' ? c.accent : c.muted;
    ctx.globalAlpha = n === 'Earth' ? 0.55 : 0.3;
    ctx.beginPath();
    ctx.ellipse(cx, cy, ring(i), ring(i) * squash, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  // Planets, farthest first, so nearer ones (and the sun) cover them.
  const bodies = names.map((n, i) => {
    const [x, y] = helioAt(n, t);
    const a = Math.atan2(y, x) + (v.spin ?? 0);
    return { n, px: cx + ring(i) * Math.cos(a), py: cy - ring(i) * Math.sin(a) * squash, r: base * LOOKS[n].size * (v.inner ? 1.6 : 1), a };
  });
  const sun = () => {
    const g = ctx.createRadialGradient(cx - sunR * 0.3, cy - sunR * 0.3, sunR * 0.1, cx, cy, sunR);
    g.addColorStop(0, '#fff7da');
    g.addColorStop(0.45, '#ffc451');
    g.addColorStop(1, '#ff8d27');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
    ctx.fill();
  };
  const order = bodies.slice().sort((a, b) => a.py - b.py);
  let sunDrawn = false;
  for (const b of order) {
    if (!sunDrawn && b.py > cy) (sun(), (sunDrawn = true));
    planet(ctx, b, cx, cy, squash, t, v);
  }
  if (!sunDrawn) sun();

  if (v.names) {
    // Each name below its planet, or else above, right or left: the first spot that is clear and on the canvas.
    const size = Math.max(9 * v.dpr, Math.min(base * 1.5, R * 0.06));
    ctx.font = `${size}px ${v.font}`;
    ctx.fillStyle = c.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const taken: number[][] = [];
    const clear = (x: number, y: number, tw: number) =>
      x >= 0 && y >= 0 && x + tw <= w && y + size <= h && !taken.some(([a, b, c2, d]) => x < c2 && x + tw > a && y < d && y + size > b);
    for (const b of bodies.slice().sort((a, b2) => b2.r - a.r)) {
      const tw = ctx.measureText(b.n).width;
      const gap = base * 0.5 + b.r * (b.n === 'Saturn' ? 1.5 : 1);
      const spots = [
        [b.px - tw / 2, b.py + gap],
        [b.px - tw / 2, b.py - gap - size],
        [b.px + gap, b.py - size / 2],
        [b.px - gap - tw, b.py - size / 2],
      ];
      const spot = spots.find(([x, y]) => clear(x, y, tw));
      if (!spot) continue;
      taken.push([spot[0] - size * 0.2, spot[1], spot[0] + tw + size * 0.2, spot[1] + size]);
      ctx.fillText(b.n, spot[0], spot[1]);
    }
  }
}

function planet(
  ctx: CanvasRenderingContext2D,
  b: { n: string; px: number; py: number; r: number; a: number },
  cx: number,
  cy: number,
  squash: number,
  t: number,
  v: OrreryView,
) {
  const look = LOOKS[b.n];
  // Toward the sun, in screen terms.
  const dx = cx - b.px, dy = cy - b.py, d = Math.hypot(dx, dy) || 1;
  const lx = b.px + (dx / d) * b.r * 0.55, ly = b.py + (dy / d) * b.r * 0.55;
  const ringBack = b.n === 'Saturn';
  if (ringBack) saturnRing(ctx, b, look.color, squash, true);
  const g = ctx.createRadialGradient(lx, ly, b.r * 0.05, b.px, b.py, b.r * 1.15);
  g.addColorStop(0, shade(look.color, 0.35));
  g.addColorStop(0.5, look.color);
  g.addColorStop(1, shade(look.color, -0.72));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(b.px, b.py, b.r, 0, Math.PI * 2);
  ctx.fill();
  if (b.n === 'Jupiter' && b.r > 4 * v.dpr) {
    // Cloud bands.
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.px, b.py, b.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#8a5a3a';
    for (const k of [-0.45, -0.12, 0.25, 0.55]) ctx.fillRect(b.px - b.r, b.py + k * b.r, b.r * 2, b.r * 0.13);
    ctx.restore();
  }
  if (ringBack) saturnRing(ctx, b, look.color, squash, false);
  if (b.n === 'Earth') {
    // The moon, in its true direction from the Earth (geocentric ecliptic longitude).
    const m = moonAt(t).lon * RAD + (v.spin ?? 0);
    const mr = b.r * 2.3;
    ctx.fillStyle = '#d8d6cf';
    ctx.beginPath();
    ctx.arc(b.px + Math.cos(m) * mr, b.py - Math.sin(m) * mr * squash, Math.max(v.dpr, b.r * 0.27), 0, Math.PI * 2);
    ctx.fill();
  }
}

function saturnRing(ctx: CanvasRenderingContext2D, b: { px: number; py: number; r: number }, color: string, squash: number, back: boolean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = Math.max(1, b.r * 0.32);
  ctx.beginPath();
  // The ring's far half is behind the planet, its near half in front.
  ctx.ellipse(b.px, b.py, b.r * 2.05, b.r * Math.max(0.42, squash * 0.6), -0.18, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
  ctx.stroke();
  ctx.restore();
}
