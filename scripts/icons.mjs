// Renders the app icons (PNG) from one SVG with the browser.
//   node scripts/icons.mjs   → public/icon-192.png, icon-512.png, icon-maskable-512.png
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/', import.meta.url));
const icon = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0b0b0d"/>
  <g transform="translate(256 256) scale(${1 - pad})">
    <circle r="190" fill="none" stroke="#ececee" stroke-width="18"/>
    <line x1="0" y1="0" x2="0" y2="-120" stroke="#ececee" stroke-width="20" stroke-linecap="round"/>
    <line x1="0" y1="0" x2="92" y2="40" stroke="#ececee" stroke-width="20" stroke-linecap="round"/>
    <line x1="0" y1="30" x2="0" y2="-160" stroke="#8a8a90" stroke-width="6" stroke-linecap="round" transform="rotate(200)"/>
    <circle r="13" fill="#ececee"/>
  </g>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0.12], ['icon-512.png', 512, 0.12], ['icon-maskable-512.png', 512, 0.3]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${icon(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: out + name, omitBackground: false });
}
await browser.close();
console.log('icons written');
