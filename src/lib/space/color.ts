/** Any CSS color, as 0–255 red, green and blue, by painting one pixel (computed colors may be color(srgb …) or color-mix). */
let px: OffscreenCanvasRenderingContext2D | null = null;
export function rgbOf(css: string): [number, number, number] {
  px ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  if (!px) return [0, 0, 0];
  px.clearRect(0, 0, 1, 1);
  px.fillStyle = '#000';
  px.fillStyle = css;
  px.fillRect(0, 0, 1, 1);
  const d = px.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/** Light enough that light should add up on it (a dark ground)? */
export const isLight = (css: string) => {
  const [r, g, b] = rgbOf(css);
  return r * 0.3 + g * 0.59 + b * 0.11 > 128;
};

/** A CSS color expression (variables, color-mix) as the browser computes it, read through a probe element. */
export function resolveColor(probe: HTMLElement, css: string): string {
  // Browsers without color-mix() load src/legacy/runtime.js, which works it out.
  const mix = (window as { __acMix?: (value: string, el: Element) => string }).__acMix;
  if (mix) return mix(css, probe);
  probe.style.color = '';
  probe.style.color = css;
  return getComputedStyle(probe).color;
}
