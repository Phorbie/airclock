// Air Clock's mark: a dial at 10:08 with a second hand, light on near-black.
// Shared by the app icons (icons.mjs) and the store pictures (store.mjs).
export const PAPER = '#0b0b0d';
export const INK = '#ececee';

/** The dial alone, centered on 0,0 in a 512-unit square. */
const DIAL = `<circle r="190" fill="none" stroke="${INK}" stroke-width="18"/>
    <line x1="0" y1="0" x2="0" y2="-120" stroke="${INK}" stroke-width="20" stroke-linecap="round"/>
    <line x1="0" y1="0" x2="92" y2="40" stroke="${INK}" stroke-width="20" stroke-linecap="round"/>
    <line x1="0" y1="30" x2="0" y2="-160" stroke="#8a8a90" stroke-width="6" stroke-linecap="round" transform="rotate(200)"/>
    <circle r="13" fill="${INK}"/>`;

/** The square app icon: the dial on near-black, `pad` of the width kept clear around it. */
export const iconSvg = (pad, size = 512) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <rect width="512" height="512" fill="${PAPER}"/>
  <g transform="translate(256 256) scale(${1 - pad})">
    ${DIAL}
  </g>
</svg>`;

/** The dial with no background, for lockups beside the name. */
export const markSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -200 400 400" width="${size}" height="${size}">${DIAL}</svg>`;
