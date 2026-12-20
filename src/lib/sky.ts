/** Sky colors by the sun's elevation, from deep night through the blue hour and golden hour to day. */
import { solarElevation } from './sun';

// [elevation in degrees, top color, horizon color]. Kept deep enough for light text.
const STOPS: [number, string, string][] = [
  [-90, '#03050c', '#0a1124'],
  [-12, '#060a1d', '#151d42'],
  [-6, '#141a4a', '#43357a'],
  [-2, '#1f2b66', '#9a4d6c'],
  [2, '#28427f', '#c4734a'],
  [7, '#24539a', '#bf8560'],
  [13, '#1f5aa6', '#5a90c4'],
  [30, '#164a8f', '#3173b8'],
  [90, '#123f80', '#2a6bb2'],
];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, k: number) => {
  const x = rgb(a), y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * k));
};

export function skyAt(el: number): { top: string; horizon: string; paper: string } {
  let i = STOPS.findIndex(([e]) => e >= el);
  if (i <= 0) i = i === 0 ? 1 : STOPS.length - 1;
  const [e0, t0, h0] = STOPS[i - 1], [e1, t1, h1] = STOPS[i];
  const k = Math.min(1, Math.max(0, (el - e0) / (e1 - e0)));
  const top = mix(t0, t1, k), horizon = mix(h0, h1, k);
  return { top, horizon, paper: mix(top, horizon, 0.4) };
}

export const skyNow = (date: Date, lat: number, lon: number) => skyAt(solarElevation(date, lat, lon));
