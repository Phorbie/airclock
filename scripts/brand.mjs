// Air Clock's mark, the sky dial: night fading to dawn inside a white dial, its
// hands at 10:08. Shared by the app icons and favicon (icons.mjs) and the store
// pictures (store.mjs).
export const PAPER = '#0b0b0d';
export const INK = '#ececee';

/** Night at the top, dawn at the bottom. */
const SKY = [['0', '#16204a'], ['.55', '#5b4b9a'], ['.8', '#e07a6a'], ['1', '#ffc27a']];

const at = (deg, r) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)].map((n) => n.toFixed(1));
const hand = (deg, len, w) => {
  const [x, y] = at(deg, len);
  return `<line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`;
};

let n = 0;
/**
 * The dial, centered on 0,0 and 200 units to its outer edge. `mono` leaves out
 * the sky: just the ring and hands, for icons a launcher tints (Android 13's
 * themed icons).
 */
function dial(mono = false) {
  const id = `ac-sky-${n++}`;
  const face = mono
    ? ''
    : `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${SKY.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs>
    <circle r="192" fill="url(#${id})"/>`;
  return `${face}<circle r="192" fill="none" stroke="#fff" stroke-width="16"/>
    ${hand(304, 100, 24)}${hand(48, 140, 16)}<circle r="15" fill="#fff"/>`;
}

/**
 * The square app icon: the dial on near-black. `pad` is the share of the width
 * kept clear on each side (0.12: the dial's edge at 200 of 256). `corner`
 * rounds the square, for the favicon; stores round their icons themselves.
 */
export const iconSvg = (pad, size = 512, corner = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <rect width="512" height="512" rx="${corner}" fill="${PAPER}"/>
  <g transform="translate(256 256) scale(${((1 - pad) / 0.88).toFixed(4)})">${dial()}</g>
</svg>`;

/** The dial with no background, for lockups beside the name. */
export const markSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 400" width="${size}" height="${size}">${dial()}</svg>`;

/**
 * The dial alone on a clear square `size` wide, its outer edge `share` of the
 * width across: Android's adaptive icon layers (the launcher supplies the
 * background and the mask).
 */
export const dialSvg = (size, share, mono = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <g transform="translate(256 256) scale(${((512 * share) / 400).toFixed(4)})">${dial(mono)}</g>
</svg>`;
