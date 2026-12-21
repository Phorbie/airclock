/** The space backgrounds' painting, loaded with the first one a design shows. */
import { drawOrrery } from './orrery';
import { drawEarth } from './earth';
import type { Glint } from './nightsky';

export { drawNightSky } from './nightsky';

/** The brightest stars glint: each brightens and fades on its own slow beat. */
export function twinkle(ctx: CanvasRenderingContext2D, w: number, h: number, glints: Glint[], now: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  glints.forEach((g, i) => {
    const beat = Math.sin(now / (700 + ((i * 137) % 900)) + i * 2.1);
    const a = Math.max(0, beat) ** 3 * 0.55;
    if (a < 0.02) return;
    const r = g.r * (1.6 + beat);
    const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
    grad.addColorStop(0, `rgba(${g.rgb},${a})`);
    grad.addColorStop(1, `rgba(${g.rgb},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(g.x - r, g.y - r, r * 2, r * 2);
    // A faint cross of light on the brightest.
    if (i < 12) {
      ctx.fillStyle = `rgba(${g.rgb},${a * 0.5})`;
      ctx.fillRect(g.x - r * 1.6, g.y - 0.5, r * 3.2, 1);
      ctx.fillRect(g.x - 0.5, g.y - r * 1.6, 1, r * 3.2);
    }
  });
  ctx.globalCompositeOperation = 'source-over';
}

/** Faint background stars, the same every time for a screen. */
function dust(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) {
  let s = 7;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const n = Math.round((w * h) / (5200 * dpr * dpr));
  for (let i = 0; i < n; i++) {
    const x = rand() * w, y = rand() * h, b = rand() ** 3;
    ctx.fillStyle = `rgba(${b > 0.5 ? '255,236,214' : '200,214,255'},${0.15 + b * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, (0.4 + b * 1.1) * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The solar system across the whole screen, seen from above the plane, its sun low in the middle. */
export function drawSolarBg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  o: { accent: string; dpr: number; font: string; spin: number },
) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#02030a');
  g.addColorStop(1, '#070b1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  dust(ctx, w, h, o.dpr);
  drawOrrery(ctx, w, h, t, { ink: '#dfe6f5', muted: '#5d6a8a', accent: o.accent }, {
    tilt: 0.8, inner: false, names: false, cx: 0.5, cy: 0.8, reach: 1.45, spin: o.spin, dpr: o.dpr, font: o.font,
  });
}

/** Day and night on the map, filling the screen, darker than the widget so the time reads over it. */
export function drawEarthBg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  o: { accent: string; dpr: number; here?: { lat: number; lon: number } },
) {
  drawEarth(
    ctx,
    w,
    h,
    t,
    { ocean: '#061220', land: '#1f2c3b', night: 'rgb(0,1,6)', lights: '#ffcf7a', accent: o.accent, grid: 'rgba(130,160,210,0.07)' },
    { lights: true, marks: true, here: o.here, dpr: o.dpr },
  );
}
