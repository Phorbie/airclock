/**
 * The Earth, day and night: a flat world map with the sunlit half, twilight
 * and the night side, cities lit where it is dark, and the points under the
 * sun and the moon. Drawn on a canvas by the Earth widget and background.
 */
import { LAND, LIGHTS } from './land-data';
import { unpack } from './pack';
import { gmst, moonAt, sunAt } from '../astro';
import { rgbOf } from './color';

const RAD = Math.PI / 180;
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

let land: [number, number][][] | null = null;
let lights: { lat: number; lon: number; big: boolean }[] | null = null;

/** Coastlines as lon, lat pairs. */
export function coastlines(): [number, number][][] {
  if (land) return land;
  land = unpack(LAND).map((run) => {
    const out: [number, number][] = [];
    let x = 0, y = 0;
    for (let i = 0; i < run.length; i += 2) {
      x += run[i];
      y += run[i + 1];
      out.push([x / 10, y / 10]);
    }
    return out;
  });
  return land;
}

export function cityLights() {
  if (lights) return lights;
  const [run] = unpack(LIGHTS);
  lights = [];
  let x = 0;
  for (let i = 0; i < run.length; i += 2) {
    x += run[i];
    lights.push({ lon: x / 2, lat: (run[i + 1] >> 1) / 2, big: (run[i + 1] & 1) === 1 });
  }
  return lights;
}

/** The places on Earth with the sun and the moon straight overhead. */
export function subpoints(t: number) {
  const g = gmst(t);
  const sun = sunAt(t), moon = moonAt(t);
  return {
    sun: { lat: sun.dec, lon: wrap(sun.ra - g) },
    moon: { lat: moon.dec, lon: wrap(moon.ra - g) },
  };
}

/** How high the sun stands, in degrees, at a place, given the point under it. */
export function sunHeight(lat: number, lon: number, sub: { lat: number; lon: number }): number {
  const c = Math.sin(lat * RAD) * Math.sin(sub.lat * RAD) + Math.cos(lat * RAD) * Math.cos(sub.lat * RAD) * Math.cos((lon - sub.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, c))) / RAD;
}

export interface EarthColors {
  ocean: string;
  land: string;
  night: string;
  lights: string;
  accent: string;
  grid: string;
}

/**
 * Draws the map into w × h (2:1 fits exactly; other shapes are covered, cut at
 * the sides or top and bottom). `here` marks a place.
 */
export function drawEarth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  c: EarthColors,
  opts: { lights: boolean; here?: { lat: number; lon: number }; marks: boolean; dpr: number },
) {
  const mapW = Math.max(w, h * 2), mapH = mapW / 2;
  const ox = (w - mapW) / 2, oy = (h - mapH) / 2;
  const X = (lon: number) => ox + ((lon + 180) / 360) * mapW;
  const Y = (lat: number) => oy + ((90 - lat) / 180) * mapH;
  const sub = subpoints(t);

  ctx.fillStyle = c.ocean;
  ctx.fillRect(0, 0, w, h);

  // Faint lines every 30°, and the equator a little stronger.
  ctx.strokeStyle = c.grid;
  ctx.lineWidth = opts.dpr;
  ctx.beginPath();
  for (let lon = -150; lon < 180; lon += 30) (ctx.moveTo(X(lon), Y(90)), ctx.lineTo(X(lon), Y(-90)));
  for (let lat = -60; lat <= 60; lat += 30) (ctx.moveTo(X(-180), Y(lat)), ctx.lineTo(X(180), Y(lat)));
  ctx.stroke();

  ctx.fillStyle = c.land;
  ctx.beginPath();
  for (const ring of coastlines()) {
    ring.forEach(([lon, lat], i) => (i ? ctx.lineTo(X(lon), Y(lat)) : ctx.moveTo(X(lon), Y(lat))));
    ctx.closePath();
  }
  ctx.fill();

  // Night, worked out on a small grid and smoothed as it is scaled up: twilight runs to 12° below.
  const gw = 144, gh = 72;
  const shade = new OffscreenCanvas(gw, gh);
  const sc = shade.getContext('2d')!;
  const img = sc.createImageData(gw, gh);
  const [nr, ng, nb] = rgbOf(c.night);
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const alt = sunHeight(90 - ((j + 0.5) / gh) * 180, ((i + 0.5) / gw) * 360 - 180, sub.sun);
      const dark = Math.max(0, Math.min(1, (0.8 - alt) / 12.8));
      const k = (j * gw + i) * 4;
      img.data[k] = nr;
      img.data[k + 1] = ng;
      img.data[k + 2] = nb;
      img.data[k + 3] = Math.round(dark * 0.78 * 255);
    }
  sc.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(shade, ox, oy, mapW, mapH);

  if (opts.lights) {
    ctx.fillStyle = c.lights;
    const r0 = Math.max(0.8 * opts.dpr, mapW / 900);
    for (const l of cityLights()) {
      const dark = Math.max(0, Math.min(1, (-2 - sunHeight(l.lat, l.lon, sub.sun)) / 8));
      if (dark <= 0) continue;
      ctx.globalAlpha = dark * (l.big ? 0.95 : 0.7);
      ctx.beginPath();
      ctx.arc(X(l.lon), Y(l.lat), r0 * (l.big ? 1.7 : 1), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (opts.marks) {
    // The sun: a disc with a ring; the moon: a ring.
    const r = Math.max(3 * opts.dpr, mapW / 140);
    const sx = X(sub.sun.lon), sy = Y(sub.sun.lat);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4);
    glow.addColorStop(0, 'rgba(255,214,120,0.55)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 4, sy - r * 4, r * 8, r * 8);
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#e8e6df';
    ctx.lineWidth = opts.dpr * 1.2;
    ctx.beginPath();
    ctx.arc(X(sub.moon.lon), Y(sub.moon.lat), r * 0.8, 0, 7);
    ctx.stroke();
  }

  if (opts.here) {
    const r = Math.max(2.5 * opts.dpr, mapW / 260);
    const hx = X(opts.here.lon), hy = Y(opts.here.lat);
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(hx, hy, r, 0, 7);
    ctx.fill();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = opts.dpr;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(hx, hy, r * 2.4, 0, 7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
