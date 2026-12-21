/**
 * The night sky over a place right now, as a background: every star to
 * magnitude 5 in its color, the constellation figures, the Milky Way, the
 * planets, and the moon in its phase, lit from the sun's side. The view
 * faces the equator (south from the north, north from the south) with the
 * horizon low on the screen and the land dark below it. Twilight glows
 * where the sun has gone down or is about to come up.
 */
import { moonAt, planetAt, PLANETS, sunAt } from '../astro';
import { catalog, milkyWay, projector, STAR_RGB, unit } from './sky';
import { moonImage, phase } from './moonface';

export interface SkyOptions {
  lines: boolean;
  names: boolean;
  dpr: number;
  font: string;
}

/** A bright star's place, for the twinkle on top. */
export interface Glint {
  x: number;
  y: number;
  r: number;
  rgb: string;
}

const PLANET_RGB: Record<string, string> = {
  Mercury: '230,220,205', Venus: '255,250,230', Mars: '255,170,120', Jupiter: '255,240,215', Saturn: '250,230,180',
};

const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** A low ridge along the horizon, the same every time for a screen width. */
function ridge(x: number, w: number) {
  const u = x / w;
  return (
    0.5 * Math.sin(u * 7.1 + 1.3) + 0.3 * Math.sin(u * 17.3 + 0.2) + 0.14 * Math.sin(u * 41.9 + 2.2) + 0.06 * Math.sin(u * 97.1)
  );
}

export function drawNightSky(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, lat: number, lon: number, o: SkyOptions): Glint[] {
  const az = lat >= 0 ? 180 : 0;
  const fov = w >= h ? 130 : 110;
  // Tilt the view up until the horizon straight ahead sits 13% from the bottom
  // (stereographic: θ from the middle lands 2·tan(θ/2)·scale away).
  const scale = Math.max(w, h) / 4 / Math.tan((fov / 4) * (Math.PI / 180));
  const alt = (2 * Math.atan((h * 0.37) / (2 * scale)) * 180) / Math.PI;
  const pr = projector(t, lat, lon, { az, alt, fov, w, h });
  const deg = pr.perDegree;
  // The horizon bends away at the sides; a low ridge of hills follows it.
  const land: [number, number][] = [];
  for (let d = -150; d <= 150; d += 1.5) {
    const p = pr.at(...pr.toward(az + d, 0));
    if (p) land.push([p[0], p[1] - (0.6 + ridge(p[0], w)) * h * 0.012]);
  }
  const sun = sunAt(t);
  const sunV = unit(sun.ra, sun.dec);
  const sunAlt = pr.alt(...sunV);
  const glints: Glint[] = [];

  // The sky: near black overhead, a little lighter toward the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#02040b');
  sky.addColorStop(0.6, '#050a18');
  sky.addColorStop(0.87, '#0b1428');
  sky.addColorStop(1, '#0b1428');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Twilight: a glow along the horizon toward the sun while it is less than 18° down (or up).
  const dusk = smooth(-18, -2, sunAlt) * (1 - smooth(4, 14, sunAlt));
  if (dusk > 0) {
    const sp = pr.at(...sunV);
    const sx = sp ? Math.max(-w * 0.2, Math.min(w * 1.2, sp[0])) : w / 2;
    const g = ctx.createRadialGradient(sx, h * 0.9, 0, sx, h * 0.9, Math.max(w, h) * 0.75);
    g.addColorStop(0, `rgba(255,150,80,${0.42 * dusk})`);
    g.addColorStop(0.25, `rgba(190,110,120,${0.2 * dusk})`);
    g.addColorStop(0.6, `rgba(60,80,150,${0.12 * dusk})`);
    g.addColorStop(1, 'rgba(20,30,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  // Stars fade out as the sky brightens.
  const dark = 1 - 0.75 * smooth(-14, 0, sunAlt);

  ctx.globalCompositeOperation = 'lighter';

  // The Milky Way: soft overlapping glows along its line.
  for (const m of milkyWay(t)) {
    if (pr.alt(...m.v) < -8) continue;
    const p = pr.at(...m.v);
    if (!p) continue;
    const r = m.width * deg * 0.9;
    const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
    const a = 0.055 * m.glow * dark;
    g.addColorStop(0, `rgba(175,190,235,${a})`);
    g.addColorStop(0.5, `rgba(150,165,220,${a * 0.45})`);
    g.addColorStop(1, 'rgba(140,150,210,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
  }

  const c = catalog(t);
  const n = c.mag.length;
  const xs = new Float32Array(n).fill(NaN), ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = pr.alt(c.x[i], c.y[i], c.z[i]);
    if (a < -1) continue;
    const p = pr.at(c.x[i], c.y[i], c.z[i]);
    if (!p) continue;
    xs[i] = p[0];
    ys[i] = p[1];
  }

  // Constellation figures, faint, under the stars.
  if (o.lines) {
    // Lines thinner than a pixel (a small preview) are drawn a pixel wide and fainter.
    const lw = o.dpr * 0.8;
    ctx.strokeStyle = `rgba(120,150,230,${0.22 * dark * Math.min(1, lw)})`;
    ctx.lineWidth = Math.max(1, lw);
    ctx.beginPath();
    for (const run of c.figures)
      for (let k = 1; k < run.length; k++) {
        const a = run[k - 1], b = run[k];
        if (Number.isNaN(xs[a]) || Number.isNaN(xs[b])) continue;
        if (Math.hypot(xs[a] - xs[b], ys[a] - ys[b]) > w * 0.5) continue;
        // Stop short of each star, so lines join stars without covering them.
        const dx = xs[b] - xs[a], dy = ys[b] - ys[a], d = Math.hypot(dx, dy), gap = Math.min(d * 0.3, 4 * o.dpr);
        if (d < gap * 2.2) continue;
        ctx.moveTo(xs[a] + (dx / d) * gap, ys[a] + (dy / d) * gap);
        ctx.lineTo(xs[b] - (dx / d) * gap, ys[b] - (dy / d) * gap);
      }
    ctx.stroke();
  }

  // The stars, faint ones first; dimmer and redder low down.
  const size = Math.max(0.7, Math.min(1.6, deg / 6)) * o.dpr;
  for (let i = n - 1; i >= 0; i--) {
    if (Number.isNaN(xs[i])) continue;
    const m = c.mag[i];
    const a = pr.alt(c.x[i], c.y[i], c.z[i]);
    const ext = smooth(-1, 12, a);
    const bright = Math.max(0, 5.6 - m);
    const r = (0.45 + bright * 0.36) * size;
    const alpha = Math.min(1, (0.25 + bright * 0.18) * ext * dark);
    if (alpha <= 0.02) continue;
    const rgb = STAR_RGB[c.color[i]];
    if (m < 1.6) {
      const g = ctx.createRadialGradient(xs[i], ys[i], 0, xs[i], ys[i], r * 5);
      g.addColorStop(0, `rgba(${rgb},${0.35 * alpha})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(xs[i] - r * 5, ys[i] - r * 5, r * 10, r * 10);
    }
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.beginPath();
    ctx.arc(xs[i], ys[i], r, 0, Math.PI * 2);
    ctx.fill();
    if (m < 2.6 && a > 6) glints.push({ x: xs[i], y: ys[i], r: r * 2.2, rgb });
  }

  // The planets: steady points, a little bigger than the stars around them.
  ctx.font = `${Math.round(11 * o.dpr)}px ${o.font}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const name of PLANETS) {
    const q = planetAt(name, t);
    const v = unit(q.ra, q.dec);
    const a = pr.alt(...v);
    if (a < 0) continue;
    const p = pr.at(...v);
    if (!p) continue;
    const r = (name === 'Venus' || name === 'Jupiter' ? 2.4 : 1.8) * size;
    const rgb = PLANET_RGB[name];
    const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 6);
    g.addColorStop(0, `rgba(${rgb},${0.4 * dark})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(p[0] - r * 6, p[1] - r * 6, r * 12, r * 12);
    ctx.fillStyle = `rgba(${rgb},${0.95 * smooth(0, 8, a)})`;
    ctx.beginPath();
    ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
    ctx.fill();
    if (o.names) {
      ctx.fillStyle = `rgba(${rgb},0.55)`;
      ctx.fillText(name, p[0] + r * 3, p[1]);
    }
  }

  ctx.globalCompositeOperation = 'source-over';

  // Constellation names, spaced out and quiet.
  if (o.names) {
    ctx.font = `${Math.round(10 * o.dpr)}px ${o.font}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(150,170,230,${0.42 * dark})`;
    for (const k of c.names) {
      if (k.rank > 2 || pr.alt(...k.v) < 6) continue;
      const p = pr.at(...k.v);
      if (!p || p[0] < 0 || p[0] > w || p[1] < 0) continue;
      ctx.fillText(k.name.toUpperCase().split('').join(String.fromCharCode(8202)), p[0], p[1]);
    }
  }

  // The moon, larger than life, lit from the sun's direction on the screen.
  const mq = moonAt(t);
  const mv = unit(mq.ra, mq.dec);
  const ma = pr.alt(...mv);
  const mp = ma > -2 ? pr.at(...mv) : null;
  if (mp) {
    const ph = phase(t);
    // Which way the sun is from the moon on the screen: a step along the great circle toward it.
    const step = mv.map((x, i) => x + (sunV[i] - x) * 0.02) as [number, number, number];
    const len = Math.hypot(...step);
    const sp = pr.at(step[0] / len, step[1] / len, step[2] / len);
    const toward = sp ? Math.atan2(-(sp[1] - mp[1]), sp[0] - mp[0]) : 0;
    const turn = ph.waxing ? toward : toward + Math.PI;
    const d = Math.round(Math.max(18 * o.dpr, deg * 3.2));
    const glow = ctx.createRadialGradient(mp[0], mp[1], d * 0.4, mp[0], mp[1], d * 3);
    glow.addColorStop(0, `rgba(210,220,255,${0.05 + 0.18 * ph.lit})`);
    glow.addColorStop(1, 'rgba(210,220,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mp[0] - d * 3, mp[1] - d * 3, d * 6, d * 6);
    const px = Math.min(320, d);
    const img = moonImage(px, t, turn, [240, 236, 226], 0.85);
    const off = new OffscreenCanvas(px, px);
    off.getContext('2d')!.putImageData(img, 0, 0);
    ctx.drawImage(off, mp[0] - d / 2, mp[1] - d / 2, d, d);
  }

  // The land: a dark ridge, with a faint glow of towns above it.
  ctx.strokeStyle = `rgba(70,80,120,${0.35 * dark})`;
  ctx.lineWidth = 6 * o.dpr;
  ctx.filter = `blur(${6 * o.dpr}px)`;
  ctx.beginPath();
  land.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.filter = 'none';
  ctx.fillStyle = '#020307';
  ctx.beginPath();
  land.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineTo(land.at(-1)![0], h * 2);
  ctx.lineTo(land[0][0], h * 2);
  ctx.closePath();
  ctx.fill();

  return glints.slice(0, 80);
}
